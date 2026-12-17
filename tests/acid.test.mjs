import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const env = require('../src/config/env');
const { createDbPool } = require('../src/config/db');

const BASE_URL = process.env.TEST_BASE_URL || `http://localhost:${env.port}`;
const pool = createDbPool(env.databaseUrl);
const runId = crypto.randomBytes(4).toString('hex');

const cleanupShowIds = [];
const cleanupSeasonIds = [];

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
  return { status: res.status, json, raw: text };
}

describe('ACID Transactions — Integration Test Suite (API + PostgreSQL)', () => {
  let adminToken;

  before(async () => {
    const res = await apiReq('/auth/jwt/issue', {
      method: 'POST',
      body: { role: 'admin' },
    });
    assert.equal(res.status, 200, 'Expected local admin JWT to be issued');
    adminToken = res.json.accessToken;
  });

  after(async () => {
    for (const seasonId of cleanupSeasonIds) {
      await pool.query('DELETE FROM season WHERE id = $1', [seasonId]);
    }
    for (const showId of cleanupShowIds) {
      await pool.query('DELETE FROM season WHERE tv_show_id = $1', [showId]);
      await pool.query('DELETE FROM tv_show WHERE id = $1', [showId]);
    }
    await pool.end();
  });

  it('Atomicity (COMMIT): creates tv_show + first_season together and records audit event', async () => {
    const title = `ACID Commit Show ${runId}`;
    const traceId = `acid-commit-${runId}`;

    const res = await apiReq('/api/tv-shows/with-first-season', {
      method: 'POST',
      token: adminToken,
      requestId: traceId,
      body: {
        tvShow: { title, locale: 'es', release_date: '2026-02-01' },
        firstSeason: { title: `${title} - T1`, season_number: 1, runtime: 340 },
      },
    });

    assert.equal(res.status, 201);
    assert.equal(res.json.transaction, 'COMMIT');
    const showId = res.json.tv_show.id;
    const seasonId = res.json.first_season.id;
    cleanupSeasonIds.push(seasonId);
    cleanupShowIds.push(showId);

    const dbShow = await pool.query('SELECT id, title FROM tv_show WHERE id = $1', [showId]);
    const dbSeason = await pool.query('SELECT id, tv_show_id, season_number FROM season WHERE id = $1', [seasonId]);
    assert.equal(dbShow.rows.length, 1);
    assert.equal(dbSeason.rows.length, 1);
    assert.equal(Number(dbSeason.rows[0].tv_show_id), Number(showId));

    const audit = await pool.query(
      'SELECT operation, result FROM audit_event WHERE request_id = $1 AND operation = $2',
      [traceId, 'TV_SHOW_ACID_COMMIT']
    );
    assert.equal(audit.rows.length, 1);
    assert.equal(audit.rows[0].result, 'committed');
  });

  it('Atomicity (ROLLBACK via DB NOT NULL 23502): leaves 0 persisted rows when second step fails', async () => {
    const title = `ACID Rollback DB ${runId}`;

    const res = await apiReq('/api/tv-shows/with-first-season', {
      method: 'POST',
      token: adminToken,
      body: {
        tvShow: { title, locale: 'es' },
        firstSeason: { title: `${title} - T1`, season_number: 1 },
        simulateFailure: true,
      },
    });

    assert.equal(res.status, 400);
    assert.equal(res.json.error, 'ACID_ROLLBACK_EXECUTED');

    const dbShow = await pool.query('SELECT id FROM tv_show WHERE title = $1', [title]);
    assert.equal(dbShow.rows.length, 0, 'ROLLBACK failed: tv_show row persisted after DB error');

    const dbSeason = await pool.query('SELECT id FROM season WHERE title = $1', [`${title} - T1`]);
    assert.equal(dbSeason.rows.length, 0, 'ROLLBACK failed: season row persisted');
  });

  it('Atomicity (ROLLBACK via validation): reverts tv_show if firstSeason.title is missing', async () => {
    const title = `ACID Rollback Val ${runId}`;

    const res = await apiReq('/api/tv-shows/with-first-season', {
      method: 'POST',
      token: adminToken,
      body: {
        tvShow: { title, locale: 'en' },
        firstSeason: { title: '', season_number: 1 },
      },
    });

    assert.equal(res.status, 400);
    assert.equal(res.json.error, 'ACID_SECOND_STEP_VALIDATION_FAILED');

    const dbShow = await pool.query('SELECT id FROM tv_show WHERE title = $1', [title]);
    assert.equal(dbShow.rows.length, 0, 'ROLLBACK failed: tv_show row persisted after validation error');
  });

  it('Consistency: enforces unique tv_show title (409) and prevents deleting show with active season (409)', async () => {
    const title = `ACID Consistency Show ${runId}`;

    const created = await apiReq('/api/tv-shows/with-first-season', {
      method: 'POST',
      token: adminToken,
      body: {
        tvShow: { title, locale: 'es' },
        firstSeason: { title: `${title} - T1`, season_number: 1 },
      },
    });
    assert.equal(created.status, 201);
    const showId = created.json.tv_show.id;
    const seasonId = created.json.first_season.id;
    cleanupSeasonIds.push(seasonId);
    cleanupShowIds.push(showId);

    // Duplicate unique title must fail with 409 Conflict
    const duplicate = await apiReq('/api/tv-shows/with-first-season', {
      method: 'POST',
      token: adminToken,
      body: {
        tvShow: { title, locale: 'es' },
        firstSeason: { title: `${title} - Dup`, season_number: 1 },
      },
    });
    assert.equal(duplicate.status, 409);

    // Deleting show while season is active must fail with 409 Conflict
    const blockedDelete = await apiReq(`/api/tv-shows/${showId}`, {
      method: 'DELETE',
      token: adminToken,
    });
    assert.equal(blockedDelete.status, 409);
  });

  it('Isolation: concurrent ACID creations with same unique title allow exactly 1 COMMIT and 1 Conflict', async () => {
    const raceTitle = `ACID Isolation Race ${runId}`;
    const payload = {
      tvShow: { title: raceTitle, locale: 'en' },
      firstSeason: { title: `${raceTitle} - S1`, season_number: 1, runtime: 280 },
    };

    const [resA, resB] = await Promise.all([
      apiReq('/api/tv-shows/with-first-season', { method: 'POST', token: adminToken, body: payload }),
      apiReq('/api/tv-shows/with-first-season', { method: 'POST', token: adminToken, body: payload }),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [201, 409], `Expected [201, 409] under concurrency, got ${JSON.stringify(statuses)}`);

    const winner = resA.status === 201 ? resA.json : resB.json;
    cleanupSeasonIds.push(winner.first_season.id);
    cleanupShowIds.push(winner.tv_show.id);

    const { rows } = await pool.query('SELECT id FROM tv_show WHERE title = $1', [raceTitle]);
    assert.equal(rows.length, 1, 'Exactly one tv_show row must exist after concurrent race');
  });

  it('Durability: committed ACID records remain readable from a separate PostgreSQL connection', async () => {
    const title = `ACID Durability Show ${runId}`;
    const created = await apiReq('/api/tv-shows/with-first-season', {
      method: 'POST',
      token: adminToken,
      body: {
        tvShow: { title, locale: 'fr' },
        firstSeason: { title: `${title} - S1`, season_number: 1, runtime: 250 },
      },
    });
    assert.equal(created.status, 201);
    cleanupSeasonIds.push(created.json.first_season.id);
    cleanupShowIds.push(created.json.tv_show.id);

    // Open a brand new isolated pool to verify persisted state
    const freshPool = createDbPool(env.databaseUrl);
    try {
      const { rows } = await freshPool.query(
        `
        SELECT ts.id AS show_id, ts.title AS show_title, s.id AS season_id, s.title AS season_title
        FROM tv_show ts
        JOIN season s ON s.tv_show_id = ts.id
        WHERE ts.id = $1
        `,
        [created.json.tv_show.id]
      );
      assert.equal(rows.length, 1);
      assert.equal(rows[0].show_title, title);
      assert.equal(rows[0].season_title, `${title} - S1`);
    } finally {
      await freshPool.end();
    }
  });
});
