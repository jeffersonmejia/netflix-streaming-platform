/**
 * Dependency Inversion Principle (DIP) — Composition Root
 * Instantiates and wires infrastructure, design patterns (Observer & Adapter),
 * repositories, services, middlewares, and controllers.
 */

const env = require('./config/env');
const { createDbPool } = require('./config/db');
const { EventBus } = require('./patterns/EventBus');
const { ConsoleJsonObserver } = require('./patterns/ConsoleJsonObserver');
const { LokiLogObserver } = require('./patterns/LokiLogObserver');
const { PgErrorAdapter } = require('./patterns/PgErrorAdapter');
const { Auth0ClaimsAdapter } = require('./patterns/Auth0ClaimsAdapter');

const { CatalogRepository } = require('./repositories/catalogRepository');
const { MovieRepository } = require('./repositories/movieRepository');
const { TvShowRepository } = require('./repositories/tvShowRepository');
const { SeasonRepository } = require('./repositories/seasonRepository');
const { RoleRepository } = require('./repositories/roleRepository');

const { AuthService } = require('./services/authService');
const { CatalogService } = require('./services/catalogService');
const { MovieService } = require('./services/movieService');
const { TvShowService } = require('./services/tvShowService');
const { SeasonService } = require('./services/seasonService');
const { ArtworkService } = require('./services/artworkService');

const { AuthController } = require('./controllers/authController');
const { CatalogController } = require('./controllers/catalogController');
const { MovieController } = require('./controllers/movieController');
const { TvShowController } = require('./controllers/tvShowController');
const { SeasonController } = require('./controllers/seasonController');

const { createRequestContextMiddleware } = require('./middlewares/requestContext');
const { createAuthMiddleware } = require('./middlewares/authMiddleware');
const { createErrorHandler } = require('./middlewares/errorHandler');

function createContainer() {
  const pool = createDbPool(env.databaseUrl);

  // Observer Pattern (OCP: add observers without modifying services)
  const eventBus = new EventBus(env.serviceName);
  const consoleObserver = new ConsoleJsonObserver();
  const lokiObserver = new LokiLogObserver(env.lokiUrl);
  eventBus.subscribe(consoleObserver).subscribe(lokiObserver);

  // Repositories
  const roleRepository = new RoleRepository(pool);
  const catalogRepository = new CatalogRepository(pool);
  const movieRepository = new MovieRepository(pool);
  const tvShowRepository = new TvShowRepository(pool);
  const seasonRepository = new SeasonRepository(pool);

  // Adapter Pattern
  const pgErrorAdapter = new PgErrorAdapter();
  const claimsAdapter = new Auth0ClaimsAdapter(roleRepository);

  // Services
  const authService = new AuthService({
    env,
    claimsAdapter,
    eventBus,
    roleRepository,
  });
  const catalogService = new CatalogService({ catalogRepository, eventBus });
  const movieService = new MovieService({ movieRepository, roleRepository, eventBus });
  const tvShowService = new TvShowService({ tvShowRepository, roleRepository, eventBus });
  const seasonService = new SeasonService({
    seasonRepository,
    tvShowRepository,
    roleRepository,
    eventBus,
  });
  const artworkService = new ArtworkService();

  // Controllers
  const authController = new AuthController({
    authService,
    claimsAdapter,
    eventBus,
    roleRepository,
  });
  const catalogController = new CatalogController(catalogService);
  const movieController = new MovieController(movieService);
  const tvShowController = new TvShowController(tvShowService);
  const seasonController = new SeasonController(seasonService);

  // Middlewares
  const requestContextMiddleware = createRequestContextMiddleware(eventBus);
  const authMiddleware = createAuthMiddleware({ authService, claimsAdapter, eventBus });
  const errorHandler = createErrorHandler({ pgErrorAdapter, eventBus });

  return {
    env,
    pool,
    eventBus,
    lokiObserver,
    repositories: {
      roleRepository,
      catalogRepository,
      movieRepository,
      tvShowRepository,
      seasonRepository,
    },
    services: {
      authService,
      catalogService,
      movieService,
      tvShowService,
      seasonService,
      artworkService,
    },
    controllers: {
      authController,
      catalogController,
      movieController,
      tvShowController,
      seasonController,
    },
    middlewares: {
      requestContextMiddleware,
      ...authMiddleware,
      errorHandler,
    },
  };
}

module.exports = { createContainer };
