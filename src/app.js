const fs = require('fs');
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const session = require('express-session');
const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const GitHubStrategy = require('passport-github2').Strategy;
const rateLimit = require('express-rate-limit');
const { NotFoundError } = require('./errors/AppError');

function configurePassport(env, claimsAdapter) {
  passport.serializeUser((user, done) => done(null, user));
  passport.deserializeUser((obj, done) => done(null, obj));

  if (env.google.clientId && !env.google.clientId.includes('your-google')) {
    passport.use(
      new GoogleStrategy(
        {
          clientID: env.google.clientId,
          clientSecret: env.google.clientSecret,
          callbackURL: env.google.callbackUrl,
        },
        async (_accessToken, _refreshToken, profile, done) => {
          try {
            const email = profile.emails?.[0]?.value || null;
            const normalized = await claimsAdapter.adapt({
              payload: {
                sub: `google|${profile.id}`,
                email,
                name: profile.displayName || email,
                picture: profile.photos?.[0]?.value || null,
              },
              tokenType: 'session-google',
            });
            done(null, { ...normalized, provider: 'google' });
          } catch (err) {
            done(err);
          }
        }
      )
    );
  }

  if (env.github.clientId && !env.github.clientId.includes('your-github')) {
    passport.use(
      new GitHubStrategy(
        {
          clientID: env.github.clientId,
          clientSecret: env.github.clientSecret,
          callbackURL: env.github.callbackUrl,
        },
        async (_accessToken, _refreshToken, profile, done) => {
          try {
            const email = profile.emails?.[0]?.value || null;
            const normalized = await claimsAdapter.adapt({
              payload: {
                sub: `github|${profile.id}`,
                email,
                name: profile.displayName || profile.username,
                picture: profile.photos?.[0]?.value || null,
              },
              tokenType: 'session-github',
            });
            done(null, { ...normalized, provider: 'github' });
          } catch (err) {
            done(err);
          }
        }
      )
    );
  }
}

function createApp(container) {
  const { env, pool, controllers, middlewares, services } = container;
  const app = express();

  app.set('trust proxy', 1);
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(
    session({
      name: 'netflix_platform.sid',
      secret: env.sessionSecret,
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: env.nodeEnv === 'production' && env.appBaseUrl.startsWith('https://'),
        maxAge: 1000 * 60 * 60 * 4,
      },
    })
  );

  configurePassport(env, services.authService.claimsAdapter);
  app.use(passport.initialize());
  app.use(passport.session());

  app.use(middlewares.requestContextMiddleware);

  const authRateLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
  });

  // ---------------------------------------------------------------------------
  // Public Health Endpoint & Allowlisted Same-Origin Artwork Image Proxy
  // ---------------------------------------------------------------------------
  app.get('/api/media/image', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const img = await services.artworkService.fetchProxiedImage(rawUrl);
    if (!img) {
      return res.status(404).end();
    }
    res.setHeader('Content-Type', img.contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.send(img.buffer);
  });

  app.get('/api/health', async (req, res) => {
    let dbStatus = 'down';
    try {
      await pool.query('SELECT 1');
      dbStatus = 'up';
    } catch {
      dbStatus = 'down';
    }

    res.status(dbStatus === 'up' ? 200 : 503).json({
      status: dbStatus === 'up' ? 'ok' : 'degraded',
      service: env.serviceName,
      database: dbStatus,
      timestamp: new Date().toISOString(),
      requestId: req.requestId,
    });
  });

  // ---------------------------------------------------------------------------
  // Authentication Routes (Auth0 OIDC, Google/GitHub OAuth, Local JWT, Logout)
  // ---------------------------------------------------------------------------
  const authRouter = express.Router();
  authRouter.use(authRateLimiter);
  authRouter.get('/status', controllers.authController.status);
  authRouter.get('/auth0', controllers.authController.auth0Login);
  authRouter.get('/auth0/callback', controllers.authController.auth0Callback);
  authRouter.post('/auth0/token', controllers.authController.auth0Token);
  authRouter.post('/jwt/issue', controllers.authController.issueLocalToken);
  authRouter.get('/google', controllers.authController.googleLogin);
  authRouter.get('/google/callback', controllers.authController.googleCallback);
  authRouter.get('/github', controllers.authController.githubLogin);
  authRouter.get('/github/callback', controllers.authController.githubCallback);
  authRouter.post('/logout', controllers.authController.logout);
  authRouter.get('/logout', controllers.authController.logout);
  app.use('/auth', authRouter);

  // ---------------------------------------------------------------------------
  // Protected API Routes (All /api/* except /api/health require valid auth)
  // ---------------------------------------------------------------------------
  const apiRouter = express.Router();
  apiRouter.use(middlewares.requireAuth);

  // Current authenticated user profile
  apiRouter.get('/me', (req, res) => {
    res.json({
      authenticated: true,
      user: req.authContext,
      requestId: req.requestId,
    });
  });

  // Catalog & Analytics (viewer + admin)
  apiRouter.get('/catalog/home', controllers.catalogController.getHome);
  apiRouter.get('/stats/summary', controllers.catalogController.getStatsSummary);
  apiRouter.get('/stats/top', controllers.catalogController.getTopRanking);
  apiRouter.get('/media/artwork', async (req, res, next) => {
    try {
      const { title = '', type = 'movie', year = '' } = req.query;
      const artwork = await services.artworkService.resolveArtwork({ title, type, year });
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.json(artwork);
    } catch (err) {
      next(err);
    }
  });

  // Controlled 500 error test endpoint (admin only, verifies safe 500 handling without secret leaks)
  apiRouter.get('/diagnostics/simulate-error', middlewares.requireRole('admin'), () => {
    throw new Error('Simulated internal failure (must never leak stack or secrets)');
  });

  // CRUD 1: Movies
  apiRouter.get('/movies', controllers.movieController.list);
  apiRouter.get('/movies/:id', controllers.movieController.getById);
  apiRouter.post('/movies', middlewares.requireRole('admin'), controllers.movieController.create);
  apiRouter.put('/movies/:id', middlewares.requireRole('admin'), controllers.movieController.update);
  apiRouter.delete('/movies/:id', middlewares.requireRole('admin'), controllers.movieController.remove);

  // CRUD 2: TV Shows + ACID Transaction
  apiRouter.get('/tv-shows', controllers.tvShowController.list);
  apiRouter.post(
    '/tv-shows/with-first-season',
    middlewares.requireRole('admin'),
    controllers.tvShowController.createWithFirstSeason
  );
  apiRouter.get('/tv-shows/:id', controllers.tvShowController.getById);
  apiRouter.post('/tv-shows', middlewares.requireRole('admin'), controllers.tvShowController.create);
  apiRouter.put('/tv-shows/:id', middlewares.requireRole('admin'), controllers.tvShowController.update);
  apiRouter.delete('/tv-shows/:id', middlewares.requireRole('admin'), controllers.tvShowController.remove);

  // CRUD 3: Seasons
  apiRouter.get('/seasons', controllers.seasonController.list);
  apiRouter.get('/seasons/:id', controllers.seasonController.getById);
  apiRouter.post('/seasons', middlewares.requireRole('admin'), controllers.seasonController.create);
  apiRouter.put('/seasons/:id', middlewares.requireRole('admin'), controllers.seasonController.update);
  apiRouter.delete('/seasons/:id', middlewares.requireRole('admin'), controllers.seasonController.remove);

  // Unknown API routes -> 404
  apiRouter.use((req, _res, next) => {
    next(new NotFoundError(`Endpoint no encontrado: ${req.method} ${req.originalUrl}`));
  });

  app.use('/api', apiRouter);

  // ---------------------------------------------------------------------------
  // Static React + Vite Build (Single-origin serving on port 3000)
  // ---------------------------------------------------------------------------
  const clientDistPath = path.resolve(__dirname, '../client/dist');
  if (fs.existsSync(clientDistPath)) {
    app.use(express.static(clientDistPath));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/auth')) return next();
      return res.sendFile(path.join(clientDistPath, 'index.html'));
    });
  }

  // Global Error Handler (400, 401, 403, 404, 409, 500)
  app.use(middlewares.errorHandler);

  return app;
}

module.exports = { createApp };
