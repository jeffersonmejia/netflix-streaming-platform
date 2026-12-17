# Security as Code (Auth0 + OAuth 2.0 / OIDC + RBAC)

Esta carpeta contiene la configuración declarativa de identidad y autorización parametrizada (sin secretos embebidos) para **Netflix Streaming Platform**:

- **`tenant.yaml`**: Define la aplicación web OIDC (`http://localhost:3000/auth/auth0/callback`), el Resource Server (API protegida con `RS256`, `enforce_policies: true` y `token_dialect: access_token_authz`), los permisos (`read:catalog`, `write:catalog`, `read:audit`, más compatibilidad con `read:nodes`/`write:nodes`) y los roles RBAC (`Cluster Viewer` -> `viewer` y `Cluster Admin` -> `admin`).
- **`deploy.sh`**: Aplica `tenant.yaml` usando `auth0-deploy-cli` leyendo las credenciales M2M únicamente desde `.env` en tiempo de ejecución y eliminando el archivo temporal `config.local.json` al salir.
- **`provision-users.js`**: Reconcilia de manera idempotente las cuentas de prueba declarativas y sus asignaciones de rol en Auth0.

## Alineación con la aplicación

1. El backend valida JWT RS256 contra JWKS de Auth0 (`https://${AUTH0_DOMAIN}/.well-known/jwks.json`) comprobando firma criptográfica, `issuer`, `audience` y `exp`.
2. `Auth0ClaimsAdapter` (`src/patterns/Auth0ClaimsAdapter.js`) normaliza los permisos/roles de Auth0 (`write:catalog`, `write:nodes`, `read:audit`, o claim de roles) hacia el modelo interno (`viewer` / `admin`) y usa la tabla `app_user_roles` como respaldo local cuando un proveedor social (Google/GitHub) no incluye claims RBAC.
3. URLs a confirmar en Auth0 Application Settings:
   - **Allowed Callback URLs**: `http://localhost:3000/auth/auth0/callback`
   - **Allowed Logout URLs**: `http://localhost:3000, http://localhost:3000/`
   - **Allowed Web Origins**: `http://localhost:3000`
