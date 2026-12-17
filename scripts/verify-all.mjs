import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const env = require('../src/config/env');
const { createDbPool } = require('../src/config/db');

const BASE_URL = process.env.VERIFY_BASE_URL || `http://localhost:${env.port}`;
const LOKI_URL = env.lokiUrl || 'http://localhost:3100';
const pool = createDbPool(env.databaseUrl);

const results = [];

async function step(name, fn) {
  const start = Date.now();
  try {
    const detail = await fn();
    results.push({ name, status: 'PASS', ms: Date.now() - start, detail: detail || '' });
    console.log(`  [PASS] ${name}${detail ? ` — ${detail}` : ''}`);
  } catch (err) {
    results.push({ name, status: 'FAIL', ms: Date.now() - start, detail: err.message });
    console.error(`  [FAIL] ${name} — ${err.message}`);
    throw err;
  }
}

async function req(path, { method = 'GET', token = null, body = null, requestId = null } = {}) {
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

async function main() {
  console.log(`\n=== Netflix Streaming Platform — End-to-End Verification (${BASE_URL}) ===\n`);

  const runSuffix = crypto.randomBytes(4).toString('hex');
  const traceRequestId = `verify-trace-${runSuffix}`;

  await step('1. Public /api/health & PostgreSQL connectivity', async () => {
    const res = await req('/api/health', { requestId: traceRequestId });
    assert.equal(res.status, 200);
    assert.equal(res.json.status, 'ok');
    assert.equal(res.json.database, 'up');

    const { rows } = await pool.query(`
      SELECT
        (SELECT COUNT(*)::int FROM movie) AS movies,
        (SELECT COUNT(*)::int FROM tv_show) AS tv_shows,
        (SELECT COUNT(*)::int FROM season) AS seasons,
        (SELECT COUNT(*)::int FROM view_summary) AS summaries
    `);
    assert.ok(rows[0].movies > 10000);
    assert.ok(rows[0].tv_shows > 4000);
    assert.ok(rows[0].seasons > 8000);
    assert.ok(rows[0].summaries > 30000);
    return `movies=${rows[0].movies}, tv_shows=${rows[0].tv_shows}, seasons=${rows[0].seasons}, view_summary=${rows[0].summaries}`;
  });

  let adminToken;
  let viewerToken;

  await step('2. Auth & RBAC: 401 sin credenciales, 401 JWT inválido, 401 JWT caducado', async () => {
    const noAuth = await req('/api/movies');
    assert.equal(noAuth.status, 401);

    const invalidAuth = await req('/api/movies', { token: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.invalid_sig' });
    assert.equal(invalidAuth.status, 401);

    const expIssue = await req('/auth/jwt/issue', {
      method: 'POST',
      body: { role: 'viewer', expiresIn: '1s' },
    });
    assert.equal(expIssue.status, 200);
    await new Promise((r) => setTimeout(r, 1300));
    const expiredCall = await req('/api/movies', { token: expIssue.json.accessToken });
    assert.equal(expiredCall.status, 401);

    const viewerRes = await req('/auth/jwt/issue', { method: 'POST', body: { role: 'viewer' } });
    const adminRes = await req('/auth/jwt/issue', { method: 'POST', body: { role: 'admin' } });
    viewerToken = viewerRes.json.accessToken;
    adminToken = adminRes.json.accessToken;

    const okRead = await req('/api/movies?limit=3', { token: viewerToken });
    assert.equal(okRead.status, 200);

    const forbiddenWrite = await req('/api/movies', {
      method: 'POST',
      token: viewerToken,
      body: { title: `Forbidden ${runSuffix}` },
    });
    assert.equal(forbiddenWrite.status, 403);
    return '401(missing), 401(invalid), 401(expired), 200(viewer read), 403(viewer write)';
  });

  await step('3. Catalog Home & view_summary Stats (WEEKLY / SEMI_ANNUALLY)', async () => {
    const home = await req('/api/catalog/home?duration=WEEKLY', { token: viewerToken });
    assert.equal(home.status, 200);
    assert.ok(home.json.hero?.title);

    const stats = await req('/api/stats/summary?duration=SEMI_ANNUALLY', { token: viewerToken });
    assert.equal(stats.status, 200);
    assert.ok(stats.json.total_hours_viewed > 0);

    const top = await req('/api/stats/top?duration=WEEKLY&limit=5', { token: viewerToken });
    assert.equal(top.status, 200);
    assert.equal(top.json.items.length, 5);
    return `hero="${home.json.hero.title}", top5 loaded`;
  });

  await step('4. CRUD 1 — Movie (Create, Read, Update, Soft Delete + Cleanup)', async () => {
    const created = await req('/api/movies', {
      method: 'POST',
      token: adminToken,
      body: { title: `Verify Movie ${runSuffix}`, runtime: 118, locale: 'es', release_date: '2026-01-10' },
    });
    assert.equal(created.status, 201);
    const id = created.json.id;

    const fetched = await req(`/api/movies/${id}`, { token: adminToken });
    assert.equal(fetched.status, 200);

    const updated = await req(`/api/movies/${id}`, {
      method: 'PUT',
      token: adminToken,
      body: { title: `Verify Movie Updated ${runSuffix}`, runtime: 125, locale: 'es' },
    });
    assert.equal(updated.status, 200);
    assert.equal(Number(updated.json.runtime), 125);

    const deleted = await req(`/api/movies/${id}`, { method: 'DELETE', token: adminToken });
    assert.equal(deleted.status, 200);

    const afterDelete = await req(`/api/movies/${id}`, { token: adminToken });
    assert.equal(afterDelete.status, 404);

    // Hard cleanup of temporary test row so DB stays spotless
    await pool.query('DELETE FROM movie WHERE id = $1', [id]);
    return `movie #${id} CRUD + soft-delete verified`;
  });

  await step('5. CRUD 2 & 3 — TV Show + Season + 409 Integrity + Duplicate Title 409', async () => {
    const showTitle = `Verify Series ${runSuffix}`;
    const show = await req('/api/tv-shows', {
      method: 'POST',
      token: adminToken,
      body: { title: showTitle, locale: 'es' },
    });
    assert.equal(show.status, 201);
    const showId = show.json.id;

    // Duplicate title -> 409 Conflict (idx_tv_show_title)
    const dup = await req('/api/tv-shows', {
      method: 'POST',
      token: adminToken,
      body: { title: showTitle },
    });
    assert.equal(dup.status, 409);

    const season = await req('/api/seasons', {
      method: 'POST',
      token: adminToken,
      body: { title: `Season 1 ${runSuffix}`, season_number: 1, tv_show_id: showId, runtime: 360 },
    });
    assert.equal(season.status, 201);
    const seasonId = season.json.id;

    // Deleting show with active season must return 409 Conflict
    const blockedDelete = await req(`/api/tv-shows/${showId}`, { method: 'DELETE', token: adminToken });
    assert.equal(blockedDelete.status, 409);

    // Update & soft delete season first, then soft delete show
    const updSeason = await req(`/api/seasons/${seasonId}`, {
      method: 'PUT',
      token: adminToken,
      body: { title: `Season 1 Edited ${runSuffix}`, season_number: 1, tv_show_id: showId, runtime: 400 },
    });
    assert.equal(updSeason.status, 200);

    const delSeason = await req(`/api/seasons/${seasonId}`, { method: 'DELETE', token: adminToken });
    assert.equal(delSeason.status, 200);

    const delShow = await req(`/api/tv-shows/${showId}`, { method: 'DELETE', token: adminToken });
    assert.equal(delShow.status, 200);

    // Cleanup temporary test rows
    await pool.query('DELETE FROM season WHERE id = $1', [seasonId]);
    await pool.query('DELETE FROM tv_show WHERE id = $1', [showId]);
    return `show #${showId} + season #${seasonId} + 409 duplicate & FK protection verified`;
  });

  await step('6. ACID Transaction — COMMIT & Real ROLLBACK verified via PostgreSQL SELECT', async () => {
    const commitTitle = `ACID Commit Show ${runSuffix}`;
    const commitRes = await req('/api/tv-shows/with-first-season', {
      method: 'POST',
      token: adminToken,
      body: {
        tvShow: { title: commitTitle, locale: 'es' },
        firstSeason: { title: `${commitTitle} - S1`, season_number: 1, runtime: 320 },
      },
    });
    assert.equal(commitRes.status, 201);
    assert.equal(commitRes.json.transaction, 'COMMIT');
    const committedShowId = commitRes.json.tv_show.id;
    const committedSeasonId = commitRes.json.first_season.id;

    const rollbackTitle = `ACID Rollback Show ${runSuffix}`;
    const rollbackRes = await req('/api/tv-shows/with-first-season', {
      method: 'POST',
      token: adminToken,
      body: {
        tvShow: { title: rollbackTitle, locale: 'es' },
        firstSeason: { title: `${rollbackTitle} - S1`, season_number: 1 },
        simulateFailure: true,
      },
    });
    assert.equal(rollbackRes.status, 400);

    // Direct PostgreSQL SELECT proving ZERO rows persisted for rollbackTitle
    const { rows } = await pool.query('SELECT id FROM tv_show WHERE title = $1', [rollbackTitle]);
    assert.equal(rows.length, 0, 'ROLLBACK failed: tv_show row persisted!');

    // Cleanup committed test rows
    await pool.query('DELETE FROM season WHERE id = $1', [committedSeasonId]);
    await pool.query('DELETE FROM tv_show WHERE id = $1', [committedShowId]);
    return `COMMIT (#${committedShowId}+#${committedSeasonId}) & ROLLBACK (0 rows in DB) verified`;
  });

  await step('7. Error Handling — 400, 404, and safe 500 without secret/stack leakage', async () => {
    const badReq = await req('/api/movies', {
      method: 'POST',
      token: adminToken,
      body: { title: '' },
    });
    assert.equal(badReq.status, 400);

    const notFound = await req('/api/movies/999999999', { token: adminToken });
    assert.equal(notFound.status, 404);

    const err500 = await req('/api/diagnostics/simulate-error', { token: adminToken });
    assert.equal(err500.status, 500);
    assert.ok(!err500.raw.includes('at '), '500 response leaked stack trace!');
    assert.ok(!err500.raw.includes('postgresql://'), '500 response leaked DB URL!');
    assert.ok(!err500.raw.includes(env.jwt.secret), '500 response leaked JWT secret!');
    return '400, 404, 500 safe payload verified';
  });

  await step('8. Observability — Query Grafana Loki for traceRequestId', async () => {
    // Allow flush interval to push logs to Loki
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
    assert.ok(totalEntries > 0, `No Loki log entries found for requestId=${traceRequestId}`);
    return `Found ${totalEntries} Loki log entries for requestId=${traceRequestId}`;
  });

  await pool.end();
  console.log(`\n=== ALL ${results.length} CHECKS PASSED SUCCESSFULLY ===\n`);
}

main().catch(async (err) => {
  console.error('\nVerification aborted:', err.message);
  await pool.end();
  process.exit(1);
});
