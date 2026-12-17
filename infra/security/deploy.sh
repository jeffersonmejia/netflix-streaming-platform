#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Auth0 Security as Code Deployment Script
# Applies infra/security/tenant.yaml via auth0-deploy-cli and reconciles
# declarative test accounts & RBAC role bindings without embedding secrets.
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
ENV_FILE="${REPO_ROOT}/.env"
TENANT_YAML="${SCRIPT_DIR}/tenant.yaml"
TMP_CONFIG="${SCRIPT_DIR}/config.local.json"

cleanup() {
  if [[ -f "${TMP_CONFIG}" ]]; then
    rm -f "${TMP_CONFIG}"
  fi
}
trap cleanup EXIT

if [[ ! -f "${ENV_FILE}" ]]; then
  echo "[security-deploy] ERROR: Missing .env at ${ENV_FILE}. Copy .env.example and populate credentials." >&2
  exit 1
fi

while IFS= read -r line || [[ -n "$line" ]]; do
  line="${line%$'\r'}"
  [[ -z "$line" || "$line" =~ ^[[:space:]]*# ]] && continue
  if [[ "$line" =~ ^([A-Za-z_][A-Za-z0-9_]*)=(.*)$ ]]; then
    export "${BASH_REMATCH[1]}=${BASH_REMATCH[2]}"
  fi
done < "${ENV_FILE}"

for var_name in AUTH0_DOMAIN AUTH0_DEPLOY_CLIENT_ID AUTH0_DEPLOY_CLIENT_SECRET AUTH0_AUDIENCE; do
  if [[ -z "${!var_name:-}" ]]; then
    echo "[security-deploy] ERROR: Required variable ${var_name} is missing in .env." >&2
    exit 1
  fi
done

node -e "
const fs = require('fs');
const cfg = {
  AUTH0_DOMAIN: process.env.AUTH0_DOMAIN,
  AUTH0_CLIENT_ID: process.env.AUTH0_DEPLOY_CLIENT_ID,
  AUTH0_CLIENT_SECRET: process.env.AUTH0_DEPLOY_CLIENT_SECRET,
  AUTH0_ALLOW_DELETE: false,
  AUTH0_KEYWORD_REPLACE_MAPPINGS: {
    API_AUDIENCE: process.env.AUTH0_AUDIENCE
  }
};
fs.writeFileSync(process.argv[1], JSON.stringify(cfg, null, 2), 'utf8');
" "${TMP_CONFIG}"

echo "[security-deploy] Importing declarative Auth0 tenant configuration..."
env -u AUTH0_AUDIENCE npx auth0-deploy-cli import \
  --config_file "${TMP_CONFIG}" \
  --input_file "${TENANT_YAML}"

echo "[security-deploy] Reconciling RBAC roles and test users..."
node "${SCRIPT_DIR}/provision-users.js"

echo "[security-deploy] Security as Code deployment complete."
