import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const env = require('../src/config/env');
const { createDbPool } = require('../src/config/db');

const BASE_URL = process.env.TEST_BASE_URL || `http://localhost:${env.port}`;
const LOKI_URL = env.lokiUrl || 'http://localhost:3100';
const GRAFANA_URL = process.env.GRAFANA_URL || 'http://localhost:3001';
const pool = createDbPool(env.databaseUrl);

const runId = crypto.randomBytes(4).toString('hex');
const traceRequestId = `api-test-trace-${runId}`;

const cleanupMovieIds = [];
const cleanupSeasonIds = [];
const cleanupShowIds = [];

async function apiReq(path, { method = 'GET', token = null, body = null, requestId = null } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (requestId) headers['x-request-id'] = requestId;

  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  return { status: res.status, headers: res.headers, json, raw: text };
}

describe('REST API, RBAC Security & Observability — E2E Test Suite', () => {
  let viewerToken;
  let adminToken;

  before(async () => {
    const [vRes, aRes] = await Promise.all([
      apiReq('/auth/jwt/issue', { method: 'POST', body: { role: 'viewer' } }),
      apiReq('/auth/jwt/issue', { method: 'POST', body: { role: 'admin' } }),
    ]);
    assert.equal(vRes.status, 200);
    assert.equal(aRes.status, 200);
    viewerToken = vRes.json.accessToken;
    adminToken = aRes.json.accessToken;
  });

  after(async () => {
    for (const id of cleanupSeasonIds) {
      await pool.query('DELETE FROM season WHERE id = $1', [id]);
    }
    for (const id of cleanupShowIds) {
      await pool.query('DELETE FROM tv_show WHERE id = $1', [id]);
    }
    for (const id of cleanupMovieIds) {
      await pool.query('DELETE FROM movie WHERE id = $1', [id]);
    }
    await pool.end();
  });

  describe('1. Health & Auth Status', () => {
    it('GET /api/health returns 200, database=up and echoes x-request-id', async () => {
      const res = await apiReq('/api/health', { requestId: traceRequestId });
      assert.equal(res.status, 200);
      assert.equal(res.json.status, 'ok');
      assert.equal(res.json.database, 'up');
      assert.equal(res.json.requestId, traceRequestId);
    });

    it('GET /auth/status exposes available auth providers', async () => {
      const res = await apiReq('/auth/status');
      assert.equal(res.status, 200);
      assert.ok(res.json.providers);
    });
  });

  describe('2. Authentication & RBAC Authorization', () => {
    it('rejects unauthenticated, invalid, and expired tokens with 401', async () => {
      const noToken = await apiReq('/api/movies');
      assert.equal(noToken.status, 401);

      const badToken = await apiReq('/api/movies', {
        token: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJmYWtlIn0.bad_signature',
      });
      assert.equal(badToken.status, 401);

      const shortLived = await apiReq('/auth/jwt/issue', {
        method: 'POST',
        body: { role: 'viewer', expiresIn: '1s' },
      });
      assert.equal(shortLived.status, 200);
      await new Promise((r) => setTimeout(r, 1250));
      const expired = await apiReq('/api/movies', { token: shortLived.json.accessToken });
      assert.equal(expired.status, 401);
    });

    it('GET /api/me returns normalized identity for viewer and admin', async () => {
      const viewerMe = await apiReq('/api/me', { token: viewerToken });
      assert.equal(viewerMe.status, 200);
      assert.equal(viewerMe.json.user.role, 'viewer');

      const adminMe = await apiReq('/api/me', { token: adminToken });
      assert.equal(adminMe.status, 200);
      assert.equal(adminMe.json.user.role, 'admin');
    });

    it('allows viewer reads (200) and blocks viewer writes & admin diagnostics (403)', async () => {
      const readMovies = await apiReq('/api/movies?limit=2', { token: viewerToken });
      assert.equal(readMovies.status, 200);

      const postMovie = await apiReq('/api/movies', {
        method: 'POST',
        token: viewerToken,
        body: { title: `Forbidden Movie ${runId}` },
      });
      assert.equal(postMovie.status, 403);

      const postShow = await apiReq('/api/tv-shows', {
        method: 'POST',
        token: viewerToken,
        body: { title: `Forbidden Show ${runId}` },
      });
      assert.equal(postShow.status, 403);

      const diag = await apiReq('/api/diagnostics/simulate-error', { token: viewerToken });
      assert.equal(diag.status, 403);
    });
  });

  describe('3. Catalog & Analytics (view_summary)', () => {
    it('serves /api/catalog/home, /api/stats/summary, and /api/stats/top for WEEKLY & SEMI_ANNUALLY', async () => {
      const home = await apiReq('/api/catalog/home?duration=WEEKLY', { token: viewerToken });
      assert.equal(home.status, 200);
      assert.ok(home.json.hero?.title);

      const summary = await apiReq('/api/stats/summary?duration=SEMI_ANNUALLY', { token: viewerToken });
      assert.equal(summary.status, 200);
      assert.ok(Number(summary.json.total_hours_viewed) > 0);

      const top = await apiReq('/api/stats/top?duration=WEEKLY&limit=5', { token: viewerToken });
      assert.equal(top.status, 200);
      assert.equal(top.json.items.length, 5);
    });

    it('rejects invalid duration query param with 400', async () => {
      const badDuration = await apiReq('/api/stats/summary?duration=YEARLY', { token: viewerToken });
      assert.equal(badDuration.status, 400);
    });
  });

  describe('4. CRUD 1 — Movies', () => {
    it('performs full Create, Read, Search, Update, and Soft Delete lifecycle', async () => {
      const title = `API Test Movie ${runId}`;
      const created = await apiReq('/api/movies', {
        method: 'POST',
        token: adminToken,
        body: { title, runtime: 115, locale: 'es', release_date: '2026-03-15' },
      });
      assert.equal(created.status, 201);
      const id = created.json.id;
      cleanupMovieIds.push(id);

      const fetched = await apiReq(`/api/movies/${id}`, { token: viewerToken });
      assert.equal(fetched.status, 200);
      assert.equal(fetched.json.title, title);

      const searched = await apiReq(`/api/movies?search=${encodeURIComponent(title)}`, { token: viewerToken });
      assert.equal(searched.status, 200);
      assert.ok(searched.json.items.some((m) => Number(m.id) === Number(id)));

      const updated = await apiReq(`/api/movies/${id}`, {
        method: 'PUT',
        token: adminToken,
        body: { title: `${title} Updated`, runtime: 132, locale: 'en' },
      });
      assert.equal(updated.status, 200);
      assert.equal(Number(updated.json.runtime), 132);

      const deleted = await apiReq(`/api/movies/${id}`, { method: 'DELETE', token: adminToken });
      assert.equal(deleted.status, 200);

      const afterDelete = await apiReq(`/api/movies/${id}`, { token: adminToken });
      assert.equal(afterDelete.status, 404);

      const dbCheck = await pool.query('SELECT deleted_at FROM movie WHERE id = $1', [id]);
      assert.ok(dbCheck.rows[0]?.deleted_at, 'Expected soft delete to set deleted_at timestamp');
    });
  });

  describe('5. CRUD 2 & 3 — TV Shows & Seasons', () => {
    it('performs full CRUD for TV Show + Season with 409 duplicate & active-season protection', async () => {
      const showTitle = `API Test Series ${runId}`;
      const createdShow = await apiReq('/api/tv-shows', {
        method: 'POST',
        token: adminToken,
        body: { title: showTitle, locale: 'es' },
      });
      assert.equal(createdShow.status, 201);
      const showId = createdShow.json.id;
      cleanupShowIds.push(showId);

      // Duplicate title -> 409
      const dupShow = await apiReq('/api/tv-shows', {
        method: 'POST',
        token: adminToken,
        body: { title: showTitle },
      });
      assert.equal(dupShow.status, 409);

      const createdSeason = await apiReq('/api/seasons', {
        method: 'POST',
        token: adminToken,
        body: { title: `${showTitle} S1`, season_number: 1, tv_show_id: showId, runtime: 360 },
      });
      assert.equal(createdSeason.status, 201);
      const seasonId = createdSeason.json.id;
      cleanupSeasonIds.push(seasonId);

      // List & Get Season
      const listSeasons = await apiReq(`/api/seasons?tv_show_id=${showId}`, { token: viewerToken });
      assert.equal(listSeasons.status, 200);
      assert.ok(listSeasons.json.items.some((s) => Number(s.id) === Number(seasonId)));

      const getSeason = await apiReq(`/api/seasons/${seasonId}`, { token: viewerToken });
      assert.equal(getSeason.status, 200);

      // Update Season
      const updSeason = await apiReq(`/api/seasons/${seasonId}`, {
        method: 'PUT',
        token: adminToken,
        body: { title: `${showTitle} S1 Edited`, season_number: 1, tv_show_id: showId, runtime: 410 },
      });
      assert.equal(updSeason.status, 200);
      assert.equal(Number(updSeason.json.runtime), 410);

      // Update TV Show
      const updShow = await apiReq(`/api/tv-shows/${showId}`, {
        method: 'PUT',
        token: adminToken,
        body: { title: `${showTitle} Edited`, locale: 'en' },
      });
      assert.equal(updShow.status, 200);

      // Deleting TV Show with active season -> 409
      const blockedDelete = await apiReq(`/api/tv-shows/${showId}`, {
        method: 'DELETE',
        token: adminToken,
      });
      assert.equal(blockedDelete.status, 409);

      // Delete Season first, then TV Show
      const delSeason = await apiReq(`/api/seasons/${seasonId}`, { method: 'DELETE', token: adminToken });
      assert.equal(delSeason.status, 200);

      const delShow = await apiReq(`/api/tv-shows/${showId}`, { method: 'DELETE', token: adminToken });
      assert.equal(delShow.status, 200);
    });
  });

  describe('6. Error Handling (400, 404, safe 500)', () => {
    it('returns 400 for validation error, 404 for unknown resource/route, and safe 500 without leaks', async () => {
      const badReq = await apiReq('/api/movies', {
        method: 'POST',
        token: adminToken,
        body: { title: '' },
      });
      assert.equal(badReq.status, 400);

      const missingResource = await apiReq('/api/movies/999999999', { token: viewerToken });
      assert.equal(missingResource.status, 404);

      const missingRoute = await apiReq('/api/non-existent-endpoint', { token: viewerToken });
      assert.equal(missingRoute.status, 404);

      const err500 = await apiReq('/api/diagnostics/simulate-error', { token: adminToken });
      assert.equal(err500.status, 500);
      assert.ok(!err500.raw.includes('at '), '500 response leaked stack trace');
      assert.ok(!err500.raw.includes('postgresql://'), '500 response leaked DATABASE_URL');
      assert.ok(!err500.raw.includes(env.jwt.secret), '500 response leaked JWT_SECRET');
    });
  });

  describe('7. Observability — Grafana + Loki', () => {
    it('pushes structured JSON logs with x-request-id to Loki and Grafana is healthy', async () => {
      await new Promise((r) => setTimeout(r, 2200));

      const endNs = `${Date.now()}000000`;
      const startNs = `${Date.now() - 5 * 60 * 1000}000000`;
      const query = encodeURIComponent(`{service="${env.serviceName}"} |= "${traceRequestId}"`);
      const lokiRes = await fetch(
        `${LOKI_URL}/loki/api/v1/query_range?query=${query}&start=${startNs}&end=${endNs}&limit=20`
      );
      assert.equal(lokiRes.status, 200);
      const lokiJson = await lokiRes.json();
      const streams = lokiJson?.data?.result || [];
      const totalEntries = streams.reduce((acc, s) => acc + (s.values?.length || 0), 0);
      assert.ok(totalEntries > 0, `Expected Loki log entries for requestId=${traceRequestId}`);

      const grafanaRes = await fetch(`${GRAFANA_URL}/api/health`);
      assert.equal(grafanaRes.status, 200);
      const grafanaJson = await grafanaRes.json();
      assert.equal(grafanaJson.database, 'ok');
    });
  });
});
