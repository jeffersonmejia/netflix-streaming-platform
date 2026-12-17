# Guía de Evidencias y Consultas LogQL

## 1. Archivos clave de arquitectura para citar

- **Contenedor DIP (SOLID):** `src/container.js`
- **Patrón Observer (Loki + Consola):** `src/patterns/EventBus.js`, `src/patterns/LokiLogObserver.js`, `src/patterns/ConsoleJsonObserver.js`
- **Patrón Adapter (PostgreSQL + Auth0 Claims):** `src/patterns/PgErrorAdapter.js`, `src/patterns/Auth0ClaimsAdapter.js`
- **Transacción ACID (`BEGIN / COMMIT / ROLLBACK`):** `src/repositories/tvShowRepository.js` (`createWithFirstSeason`)
- **Middleware de Errores Seguro:** `src/middlewares/errorHandler.js`
- **Autenticación + RBAC (`viewer` / `admin`):** `src/middlewares/authMiddleware.js`, `src/services/authService.js`
- **Extensiones SQL (Borrado Lógico):** `db/migrations/001_schema_extensions.sql`
- **Security as Code (Auth0):** `infra/security/tenant.yaml`, `infra/security/deploy.sh`
- **Sistema Visual Liquid Glass:** `client/src/styles/liquid-glass.css`, `client/src/App.jsx`

## 2. Checklist de capturas en navegador / Postman / Grafana

1. **Pantalla de acceso Liquid Glass (`http://localhost:3000`):** Mostrar login Auth0/OIDC y selector de rol.
2. **Inicio + Hero + Top 10 (`WEEKLY` y `SEMI_ANNUALLY`):** Mostrar métricas de `view_summary` y el control deslizante *Liquid Glass* (Ultraclear -> Tinted).
3. **Catálogo Películas y Series + Modal de detalle:** Abrir una serie para evidenciar las temporadas vinculadas.
4. **Panel Administración (CRUD + Transacción ACID):**
   - Alta/edición/eliminación lógica de película.
   - Ejecución exitosa (`COMMIT`) de **Registrar serie + primera temporada**.
   - Ejecución con fallo controlado (`ROLLBACK`) mostrando el mensaje HTTP 400 controlado.
5. **Control RBAC en Postman (`postman/NetflixDB_API.postman_collection.json`):**
   - `200 OK` con token válido.
   - `401 Unauthorized` sin token y con JWT inválido/expirado.
   - `403 Forbidden` con usuario `viewer` intentando `POST /api/movies`.
   - `409 Conflict` al insertar una serie duplicada (`idx_tv_show_title`).
6. **Grafana Explore (`http://localhost:3001/explore`):** Mostrar los logs JSON filtrados con las 4 consultas LogQL de abajo.

## 3. Consultas LogQL listas para Grafana Explore

1. **Todos los logs estructurados del servicio parseados como JSON:**
   ```logql
   {service="netflix-streaming-api"} | json
   ```

2. **Trazabilidad completa de una petición específica por `requestId`:**
   ```logql
   {service="netflix-streaming-api"} |= "<PEGA_AQUI_EL_REQUEST_ID>" | json
   ```

3. **Auditoría de accesos denegados (`401` / `403`) y errores controlados:**
   ```logql
   {service="netflix-streaming-api", level=~"warn|error"} | json | operation=~"AUTH_ACCESS_DENIED|APPLICATION_ERROR|UNHANDLED_SERVER_ERROR"
   ```

4. **Eventos de mutación CRUD y transacciones ACID (`COMMIT` y `ROLLBACK`):**
   ```logql
   {service="netflix-streaming-api"} | json | operation=~"MOVIE_.*|TV_SHOW_.*|SEASON_.*"
   ```
