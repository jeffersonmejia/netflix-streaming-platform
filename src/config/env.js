const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 3000,
  appBaseUrl: process.env.APP_BASE_URL || 'http://localhost:3000',
  serviceName: process.env.SERVICE_NAME || 'netflix-streaming-api',
  logLevel: process.env.LOG_LEVEL || 'info',
  lokiUrl: (process.env.LOKI_URL || 'http://localhost:3100').replace(/\/$/, ''),
  databaseUrl:
    process.env.DATABASE_URL ||
    `postgresql://${process.env.POSTGRES_USER || 'netflix_user'}:${process.env.POSTGRES_PASSWORD || 'netflix_pass_change_me'}@localhost:${process.env.POSTGRES_PORT || 5432}/${process.env.POSTGRES_DB || 'netflixdb'}`,
  sessionSecret: process.env.SESSION_SECRET || 'dev-session-secret-change-in-production',
  jwt: {
    secret: process.env.JWT_SECRET || 'dev-jwt-secret-change-in-production',
    issuer: process.env.JWT_ISSUER || 'https://netflix-platform.local',
    audience: process.env.JWT_AUDIENCE || 'https://api.tokens-app.local/v1',
    expiresIn: process.env.JWT_EXPIRES_IN || '1h',
  },
  auth0: {
    domain: process.env.AUTH0_DOMAIN || '',
    audience: process.env.AUTH0_AUDIENCE || 'https://api.tokens-app.local/v1',
    issuerBaseUrl:
      process.env.AUTH0_ISSUER_BASE_URL ||
      (process.env.AUTH0_DOMAIN ? `https://${process.env.AUTH0_DOMAIN}/` : ''),
    clientId: process.env.AUTH0_APP_CLIENT_ID || '',
    clientSecret: process.env.AUTH0_APP_CLIENT_SECRET || '',
    callbackUrl: process.env.AUTH0_CALLBACK_URL || 'http://localhost:3000/auth/auth0/callback',
    testAdminEmail: process.env.AUTH0_TEST_ADMIN_EMAIL || 'admin.test@tokens-app.local',
    testAdminPassword: process.env.AUTH0_TEST_ADMIN_PASSWORD || '',
    testViewerEmail: process.env.AUTH0_TEST_VIEWER_EMAIL || 'viewer.test@tokens-app.local',
    testViewerPassword: process.env.AUTH0_TEST_VIEWER_PASSWORD || '',
  },
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
    callbackUrl: process.env.GOOGLE_CALLBACK_URL || 'http://localhost:3000/auth/google/callback',
  },
  github: {
    clientId: process.env.GITHUB_CLIENT_ID || '',
    clientSecret: process.env.GITHUB_CLIENT_SECRET || '',
    callbackUrl: process.env.GITHUB_CALLBACK_URL || 'http://localhost:3000/auth/github/callback',
  },
};

module.exports = env;
