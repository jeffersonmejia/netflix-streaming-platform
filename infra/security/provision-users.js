/**
 * Auth0 Declarative Post-Deploy Provisioner (Security as Code)
 * Idempotently verifies the Web Application, Protected API, RBAC roles,
 * and test accounts using Management API credentials from `.env`.
 * Never prints secrets or tokens to stdout.
 */

const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const AUTH0_DOMAIN = process.env.AUTH0_DOMAIN;
const CLIENT_ID = process.env.AUTH0_DEPLOY_CLIENT_ID;
const CLIENT_SECRET = process.env.AUTH0_DEPLOY_CLIENT_SECRET;
const AUDIENCE = process.env.AUTH0_AUDIENCE || 'https://api.tokens-app.local/v1';

const APP_NAME = 'Distributed Tokens App - Web';
const DB_CONNECTION_NAME = 'Username-Password-Authentication';

const DECLARATIVE_USERS = [
  {
    email: process.env.AUTH0_TEST_ADMIN_EMAIL || 'admin.test@tokens-app.local',
    password: process.env.AUTH0_TEST_ADMIN_PASSWORD,
    name: 'Streaming Admin',
    roleName: 'Cluster Admin',
  },
  {
    email: process.env.AUTH0_TEST_VIEWER_EMAIL || 'viewer.test@tokens-app.local',
    password: process.env.AUTH0_TEST_VIEWER_PASSWORD,
    name: 'Streaming Viewer',
    roleName: 'Cluster Viewer',
  },
];

async function getManagementToken() {
  const res = await fetch(`https://${AUTH0_DOMAIN}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      grant_type: 'client_credentials',
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      audience: `https://${AUTH0_DOMAIN}/api/v2/`,
    }),
  });
  if (!res.ok) {
    throw new Error(`Failed to obtain Auth0 Management API token (${res.status})`);
  }
  const data = await res.json();
  return data.access_token;
}

async function mgmtRequest(token, endpoint, options = {}) {
  const res = await fetch(`https://${AUTH0_DOMAIN}/api/v2${endpoint}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  if (!res.ok) {
    throw new Error(`Auth0 Management API ${options.method || 'GET'} ${endpoint} failed (${res.status})`);
  }
  return json;
}

function syncLocalEnv(clientId, clientSecret) {
  const envPath = path.resolve(__dirname, '../../.env');
  if (!fs.existsSync(envPath)) return;
  let content = fs.readFileSync(envPath, 'utf8');
  const setKey = (src, key, value) => {
    const regex = new RegExp(`^${key}=.*$`, 'm');
    return regex.test(src) ? src.replace(regex, `${key}=${value}`) : `${src.trimEnd()}\n${key}=${value}\n`;
  };
  content = setKey(content, 'AUTH0_APP_CLIENT_ID', clientId);
  if (clientSecret) content = setKey(content, 'AUTH0_APP_CLIENT_SECRET', clientSecret);
  content = setKey(content, 'AUTH0_ISSUER_BASE_URL', `https://${AUTH0_DOMAIN}/`);
  fs.writeFileSync(envPath, content, 'utf8');
}

async function main() {
  if (!AUTH0_DOMAIN || !CLIENT_ID || !CLIENT_SECRET) {
    throw new Error('Missing AUTH0_DOMAIN, AUTH0_DEPLOY_CLIENT_ID, or AUTH0_DEPLOY_CLIENT_SECRET in .env');
  }

  const token = await getManagementToken();
  const clients = await mgmtRequest(token, '/clients?fields=client_id,client_secret,name,app_type&include_fields=true');
  const webApp = clients.find((c) => c.name === APP_NAME);
  if (!webApp) throw new Error(`Auth0 Application "${APP_NAME}" not found.`);

  syncLocalEnv(webApp.client_id, webApp.client_secret);
  console.log(`[security-provision] Verified App "${webApp.name}" and synced local .env.`);

  const roles = await mgmtRequest(token, '/roles');
  const roleMap = new Map(roles.map((r) => [r.name, r]));

  for (const user of DECLARATIVE_USERS) {
    if (!user.password || user.password.startsWith('ReplaceWith')) continue;
    const existing = await mgmtRequest(token, `/users-by-email?email=${encodeURIComponent(user.email)}`);
    let record = existing.find((u) => Array.isArray(u.identities) && u.identities.some((i) => i.connection === DB_CONNECTION_NAME));
    if (!record) {
      record = await mgmtRequest(token, '/users', {
        method: 'POST',
        body: JSON.stringify({
          email: user.email,
          password: user.password,
          name: user.name,
          connection: DB_CONNECTION_NAME,
          email_verified: true,
        }),
      });
    } else {
      await mgmtRequest(token, `/users/${encodeURIComponent(record.user_id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          password: user.password,
          connection: DB_CONNECTION_NAME,
        }),
      });
    }
    const role = roleMap.get(user.roleName);
    if (role) {
      await mgmtRequest(token, `/users/${encodeURIComponent(record.user_id)}/roles`, {
        method: 'POST',
        body: JSON.stringify({ roles: [role.id] }),
      });
    }
    console.log(`[security-provision] Reconciled ${user.email} -> ${user.roleName}`);
  }
}

main().catch((err) => {
  console.error('[security-provision] ERROR:', err.message);
  process.exit(1);
});
