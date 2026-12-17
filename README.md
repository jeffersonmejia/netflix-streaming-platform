# Netflix Streaming Platform — ESPE Aplicaciones Distribuidas

Plataforma web de streaming inspirada en Netflix construida con arquitectura por capas, **PostgreSQL 16**, **Node.js + Express**, **React + Vite (iOS 27 Liquid Glass)**, **Auth0 / OAuth 2.0 / OIDC / JWT / RBAC**, **Transacciones ACID** y observabilidad estructurada con **Grafana + Loki**.

## Arquitectura y Principios

- **Base de datos (`postgres:16-alpine`):** Importa `db/init/01-netflixdb.sql` (`movie`, `tv_show`, `season`, `view_summary`, índices y restricciones originales) y aplica `db/init/02-schema-extensions.sql` (borrado lógico `deleted_at`, `app_user_roles` y `audit_event`).
- **Backend por capas (`src/`):** `config`, `controllers`, `services`, `repositories`, `middlewares`, `patterns`, `errors`, `validators` y composición DIP en `src/container.js`.
- **SOLID:**
  - **SRP:** Controladores HTTP, servicios de negocio, repositorios SQL y validadores separados.
  - **DIP:** Inyección de dependencias centralizada en `src/container.js`.
  - **OCP:** `EventBus` permite agregar nuevos observadores de logs sin modificar servicios.
- **Patrones de Diseño:**
  - **Observer:** `EventBus` + `LokiLogObserver` (envío JSON a `/loki/api/v1/push`) + `ConsoleJsonObserver`.
  - **Adapter:** `PgErrorAdapter` (traduce SQLSTATE `23505`/`23503`/`22P02`/`23502`/`23514` a errores HTTP seguros) y `Auth0ClaimsAdapter` (normaliza claims Auth0 RS256 / JWT local / OAuth a `viewer`/`admin`).
- **Frontend (`client/`):** React + Vite con diseño **iOS 27 Liquid Glass**, control deslizante en tiempo real (*ultraclear* a *tinted*), skeleton loaders y animaciones con curva spring.

## Requisitos previos

- Node.js 22+ y **pnpm** (`corepack enable` o `npm install -g pnpm`)
- Docker Desktop / Docker Compose

## Puesta en marcha rápida (Windows PowerShell)

1. **Configurar variables de entorno:**
   ```powershell
   Copy-Item .env.example .env
   # Completa tus credenciales de Auth0 / OAuth en .env (nunca commitear .env)
   ```

2. **Instalar dependencias y compilar frontend con `pnpm`:**
   ```powershell
   pnpm install
   pnpm build
   ```

3. **Levantar PostgreSQL, Loki y Grafana:**
   ```powershell
   docker compose up -d postgres loki grafana
   ```

4. **Iniciar la plataforma (API + Frontend en el puerto 3000):**
   ```powershell
   pnpm start
   ```
   *(También puedes levantar todo en contenedores con `docker compose --profile full up -d --build`.)*

5. **Ejecutar la suite de verificación integral:**
   ```powershell
   pnpm verify
   ```

## URLs Locales

- **Plataforma Web + API:** `http://localhost:3000`
- **Health Check:** `http://localhost:3000/api/health`
- **Grafana (Dashboard Loki aprovisionado):** `http://localhost:3001` (`admin` / `admin`)
- **Loki Ready:** `http://localhost:3100/ready`

## Security as Code (Auth0)

Consulta [`infra/security/README.md`](infra/security/README.md) para desplegar la configuración declarativa de tenant, API RS256 y roles RBAC (`Cluster Viewer` / `Cluster Admin`) usando `pnpm auth0:deploy`.

## Evidencias y Pruebas

- Colección Postman: [`postman/NetflixDB_API.postman_collection.json`](postman/NetflixDB_API.postman_collection.json)
- Guía de evidencias y consultas LogQL: [`docs/EVIDENCIAS.md`](docs/EVIDENCIAS.md)
