import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const { EventBus } = require('../src/patterns/EventBus');
const { PgErrorAdapter } = require('../src/patterns/PgErrorAdapter');
const { Auth0ClaimsAdapter } = require('../src/patterns/Auth0ClaimsAdapter');
const {
  AppError,
  BadRequestError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  InternalServerError,
} = require('../src/errors/AppError');
const {
  parsePositiveInt,
  parsePagination,
  validateDuration,
  validateMoviePayload,
  validateTvShowPayload,
  validateSeasonPayload,
  validateTvShowWithFirstSeasonPayload,
} = require('../src/validators/catalogValidator');
const { MovieService } = require('../src/services/movieService');
const { TvShowService } = require('../src/services/tvShowService');
const { SeasonService } = require('../src/services/seasonService');

describe('SOLID & Design Patterns — Unit Test Suite', () => {
  describe('SRP (Single Responsibility Principle) — Validators decoupled from HTTP & DB', () => {
    it('validates and normalizes movie payloads independently', () => {
      const result = validateMoviePayload({
        title: '  Inception  ',
        runtime: '148',
        release_date: '2010-07-16',
        available_globally: 'true',
        locale: 'en',
      });
      assert.equal(result.title, 'Inception');
      assert.equal(result.runtime, 148);
      assert.equal(result.release_date, '2010-07-16');
      assert.equal(result.available_globally, true);
      assert.equal(result.locale, 'en');
    });

    it('rejects invalid payloads with BadRequestError (400)', () => {
      assert.throws(() => validateMoviePayload({ title: '   ' }), BadRequestError);
      assert.throws(() => validateMoviePayload({ title: 'Ok', release_date: '16-07-2010' }), BadRequestError);
      assert.throws(() => validateMoviePayload({ title: 'Ok', runtime: -5 }), BadRequestError);
      assert.throws(() => validateDuration('DAILY'), BadRequestError);
      assert.throws(() => parsePositiveInt('abc', 'id', { required: true }), BadRequestError);
    });

    it('normalizes pagination bounds safely', () => {
      const p1 = parsePagination({ page: '-2', limit: '999', search: '  matrix  ' });
      assert.deepEqual(p1, { page: 1, limit: 50, offset: 0, search: 'matrix' });

      const p2 = parsePagination({ page: '3', limit: '10' });
      assert.deepEqual(p2, { page: 3, limit: 10, offset: 20, search: '' });
    });

    it('validates TV show, season, and ACID composite payloads', () => {
      const show = validateTvShowPayload({ title: 'Dark', locale: 'de' });
      assert.equal(show.title, 'Dark');

      const season = validateSeasonPayload({
        title: 'Dark S1',
        season_number: 1,
        tv_show_id: 42,
        runtime: 500,
      });
      assert.equal(season.season_number, 1);
      assert.equal(season.tv_show_id, 42);

      const acid = validateTvShowWithFirstSeasonPayload({
        tvShow: { title: 'Dark' },
        firstSeason: { title: 'S1', season_number: 1 },
        simulateFailure: true,
      });
      assert.equal(acid.tvShow.title, 'Dark');
      assert.equal(acid.firstSeason.title, 'S1');
      assert.equal(acid.simulateFailure, true);
    });
  });

  describe('OCP (Open/Closed Principle) + Observer Pattern — EventBus', () => {
    it('allows adding new custom observers without modifying EventBus or services', () => {
      const bus = new EventBus('test-service');
      const capturedA = [];
      const capturedB = [];

      bus
        .subscribe({ update: (evt) => capturedA.push(evt) })
        .subscribe({ update: (evt) => capturedB.push(evt) });

      bus.emit({
        level: 'info',
        operation: 'CUSTOM_TEST_EVENT',
        requestId: 'req-123',
        entity: 'movie',
        entityId: 99,
        message: 'Testing OCP observer',
      });

      assert.equal(capturedA.length, 1);
      assert.equal(capturedB.length, 1);
      assert.equal(capturedA[0].service, 'test-service');
      assert.equal(capturedA[0].operation, 'CUSTOM_TEST_EVENT');
      assert.equal(capturedA[0].entityId, '99');
    });

    it('isolates failing sync and async observers so business requests never crash', () => {
      const bus = new EventBus('test-service');
      const healthyCaptured = [];

      bus
        .subscribe({
          update: () => {
            throw new Error('Sync observer boom');
          },
        })
        .subscribe({
          update: async () => {
            throw new Error('Async observer boom');
          },
        })
        .subscribe({
          update: (evt) => healthyCaptured.push(evt),
        });

      assert.doesNotThrow(() => {
        bus.emit({ operation: 'RESILIENT_EVENT', requestId: 'req-safe' });
      });
      assert.equal(healthyCaptured.length, 1);
      assert.equal(healthyCaptured[0].operation, 'RESILIENT_EVENT');
    });
  });

  describe('LSP (Liskov Substitution Principle) — AppError hierarchy', () => {
    it('ensures every concrete error subclass is substitutable for AppError', () => {
      const errors = [
        { instance: new BadRequestError('bad'), status: 400 },
        { instance: new UnauthorizedError('unauth'), status: 401 },
        { instance: new ForbiddenError('forbid'), status: 403 },
        { instance: new NotFoundError('missing'), status: 404 },
        { instance: new ConflictError('conflict'), status: 409 },
        { instance: new InternalServerError('internal'), status: 500 },
      ];

      for (const { instance, status } of errors) {
        assert.ok(instance instanceof Error);
        assert.ok(instance instanceof AppError);
        assert.equal(instance.statusCode, status);
        assert.equal(typeof instance.code, 'string');
        assert.equal(typeof instance.message, 'string');
        assert.equal(instance.isOperational, true);
      }
    });
  });

  describe('DIP & ISP (Dependency Inversion & Interface Segregation) — Services with In-Memory Mocks', () => {
    it('MovieService works with injected mock repository and mock EventBus without PostgreSQL', async () => {
      const emitted = [];
      const audits = [];
      const store = new Map();
      let seq = 1;

      const mockMovieRepo = {
        async findAll() {
          const items = [...store.values()].filter((m) => !m.deleted_at);
          return { items, total: items.length };
        },
        async findById(id) {
          const row = store.get(id);
          return row && !row.deleted_at ? row : null;
        },
        async create(data) {
          const row = { id: seq++, ...data, deleted_at: null };
          store.set(row.id, row);
          return row;
        },
        async update(id, data) {
          const row = store.get(id);
          if (!row || row.deleted_at) return null;
          const updated = { ...row, ...data };
          store.set(id, updated);
          return updated;
        },
        async softDelete(id) {
          const row = store.get(id);
          if (!row || row.deleted_at) return null;
          row.deleted_at = new Date().toISOString();
          return row;
        },
      };

      const mockRoleRepo = {
        async recordAuditEvent(evt) {
          audits.push(evt);
        },
      };

      const bus = new EventBus('unit-test');
      bus.subscribe({ update: (e) => emitted.push(e) });

      const service = new MovieService({
        movieRepository: mockMovieRepo,
        roleRepository: mockRoleRepo,
        eventBus: bus,
      });

      const ctx = { authContext: { sub: 'admin-1', role: 'admin' }, requestId: 'req-dip-1' };
      const created = await service.create({ title: 'Mocked Movie', runtime: 120 }, ctx);
      assert.equal(created.id, 1);

      const updated = await service.update(created.id, { title: 'Mocked Movie 2', runtime: 130 }, ctx);
      assert.equal(updated.title, 'Mocked Movie 2');

      const deleted = await service.remove(created.id, ctx);
      assert.ok(deleted.deleted_at);

      await assert.rejects(() => service.getById(created.id), NotFoundError);
      assert.equal(emitted.length, 3);
      assert.equal(audits.length, 3);
      assert.deepEqual(
        emitted.map((e) => e.operation),
        ['MOVIE_CREATED', 'MOVIE_UPDATED', 'MOVIE_SOFT_DELETED']
      );
    });

    it('TvShowService enforces active seasons protection (409 Conflict) via DIP mocks', async () => {
      const bus = new EventBus('unit-test');
      const tvShowService = new TvShowService({
        tvShowRepository: {
          async findById(id) {
            return { id, title: 'Series With Seasons' };
          },
          async countActiveSeasons() {
            return 2;
          },
          async softDelete() {
            throw new Error('softDelete must not be called when active seasons exist');
          },
        },
        roleRepository: { async recordAuditEvent() {} },
        eventBus: bus,
      });

      await assert.rejects(
        () => tvShowService.remove(10, { authContext: { sub: 'a', role: 'admin' }, requestId: 'r1' }),
        (err) => err instanceof ConflictError && err.code === 'TV_SHOW_HAS_ACTIVE_SEASONS'
      );
    });

    it('SeasonService rejects creation when parent tv_show does not exist (404 NotFoundError)', async () => {
      const seasonService = new SeasonService({
        seasonRepository: {},
        tvShowRepository: {
          async findById() {
            return null;
          },
        },
        roleRepository: { async recordAuditEvent() {} },
        eventBus: new EventBus('unit-test'),
      });

      await assert.rejects(
        () =>
          seasonService.create(
            { title: 'Orphan Season', season_number: 1, tv_show_id: 999 },
            { authContext: { sub: 'a', role: 'admin' }, requestId: 'r2' }
          ),
        NotFoundError
      );
    });
  });

  describe('Adapter Pattern — PgErrorAdapter & Auth0ClaimsAdapter', () => {
    it('PgErrorAdapter maps PostgreSQL SQLSTATE codes to safe AppError instances', () => {
      const adapter = new PgErrorAdapter();

      const dupShow = adapter.adapt({ code: '23505', constraint: 'idx_tv_show_title' });
      assert.ok(dupShow instanceof ConflictError);
      assert.equal(dupShow.code, 'DUPLICATE_TV_SHOW_TITLE');

      const dupGeneric = adapter.adapt({ code: '23505', constraint: 'other_unique' });
      assert.ok(dupGeneric instanceof ConflictError);
      assert.equal(dupGeneric.code, 'UNIQUE_VIOLATION');

      const fkErr = adapter.adapt({ code: '23503' });
      assert.ok(fkErr instanceof ConflictError);
      assert.equal(fkErr.code, 'FOREIGN_KEY_VIOLATION');

      const syntaxErr = adapter.adapt({ code: '22P02' });
      assert.ok(syntaxErr instanceof BadRequestError);
      assert.equal(syntaxErr.code, 'INVALID_INPUT_SYNTAX');

      const notNullErr = adapter.adapt({ code: '23502' });
      assert.ok(notNullErr instanceof BadRequestError);
      assert.equal(notNullErr.code, 'NOT_NULL_VIOLATION');

      const checkErr = adapter.adapt({ code: '23514' });
      assert.ok(checkErr instanceof BadRequestError);
      assert.equal(checkErr.code, 'CHECK_VIOLATION');

      const unknownErr = adapter.adapt({ code: 'XX999', detail: 'secret sql detail' });
      assert.ok(unknownErr instanceof InternalServerError);
      assert.ok(!unknownErr.message.includes('secret sql detail'));

      const existingAppError = new NotFoundError('Already adapted');
      assert.strictEqual(adapter.adapt(existingAppError), existingAppError);
    });

    it('Auth0ClaimsAdapter normalizes Auth0 RBAC, DB fallback, and default viewer role', async () => {
      const mockRoleRepo = {
        async findRoleBySubOrEmail(sub, email) {
          if (email === 'db-admin@example.com') return 'admin';
          return null;
        },
      };
      const adapter = new Auth0ClaimsAdapter(mockRoleRepo);

      const auth0Admin = await adapter.adapt({
        payload: {
          sub: 'auth0|123',
          email: 'a@example.com',
          permissions: ['read:catalog', 'write:catalog'],
        },
        tokenType: 'auth0-rs256',
      });
      assert.equal(auth0Admin.role, 'admin');
      assert.ok(auth0Admin.permissions.includes('write:catalog'));

      const dbFallbackAdmin = await adapter.adapt({
        payload: { sub: 'google|456', email: 'db-admin@example.com' },
        tokenType: 'session-google',
      });
      assert.equal(dbFallbackAdmin.role, 'admin');

      const defaultViewer = await adapter.adapt({
        payload: { sub: 'github|789', email: 'guest@example.com' },
        tokenType: 'session-github',
      });
      assert.equal(defaultViewer.role, 'viewer');
      assert.ok(defaultViewer.permissions.includes('read:catalog'));
      assert.ok(!defaultViewer.permissions.includes('write:catalog'));
    });
  });
});
