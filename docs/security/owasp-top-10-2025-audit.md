# Auditoría de Seguridad — OWASP Top 10:2025

- **Proyecto**: Sistema Almacén Logístico (AGD — Fondo Negro Primero)
- **Alcance**: `apps/api`, `apps/web`, `packages/contracts`
- **Fecha**: 2026-12-21
- **Metodología**: Revisión estática de código fuente (white-box) + `pnpm audit --prod`

---

## Resumen Ejecutivo

La arquitectura hexagonal (`Either`, consultas SQL parametrizadas, `scrypt`, RFC 9457 y validación de archivos por *magic bytes*) ofrece una base sólida. Se corrigieron de inmediato los hallazgos críticos de **Control de Acceso (A01)**, **enumeración de cuentas inactivas en login (A07)** y **sanitización/extensión única en documentos (A05/A08)**.

| Categoría OWASP Top 10:2025 | Riesgo Inicial | Estado Actual |
| --- | --- | --- |
| **A01:2025 — Broken Access Control** | Crítico | ✅ Corregido |
| **A02:2025 — Security Misconfiguration** | Alto | ⏳ Pendiente (decisión de despliegue) |
| **A03:2025 — Software Supply Chain Failures** | Bajo | ✅ 0 vulnerabilidades en `pnpm audit --prod` |
| **A04:2025 — Cryptographic Failures** | Medio-Alto | ⏳ Pendiente (`rejectUnauthorized` en PG TLS) |
| **A05:2025 — Injection** | Bajo | ✅ Corregido / sin hallazgos críticos |
| **A06:2025 — Insecure Design** | Medio-Alto | ⏳ Pendiente (rate limiting y política OAuth) |
| **A07:2025 — Authentication Failures** | Alto | 🟡 Parcial (enumeración en login corregida) |
| **A08:2025 — Software or Data Integrity Failures** | Medio | ✅ Mejorado (límite base64 + extensión única por MIME) |
| **A09:2025 — Security Logging and Alerting Failures** | Medio | ⏳ Pendiente |
| **A10:2025 — Mishandling of Exceptional Conditions** | Bajo-Medio | ⏳ Pendiente (timeouts en `fetch` OAuth) |

---

## Detalle por Categoría

### A01:2025 — Broken Access Control *(Corregido)*
- **IDOR en adjuntos y PDFs oficiales**:
  - Se crearon `ExpedienteAttachmentAuthorizer` y `OfficialPdfAccessAuthorizer` en `apps/api/src/documents/application/authorizers/document.authorizers.ts`.
  - Se aplicó `@Authorize(...)` en `UploadAttachmentHandler`, `ListAttachmentsHandler` y `GenerateOfficialPdfHandler`.
  - Se valida `customs_agent_id === actor.id` para `CUSTOMS_AGENT` y `warehouse_id === actor.warehouseId` para roles no globales; ante falta de permisos o inexistencia se retorna `404`.
- **Restricción de `warehouseId` controlado por el cliente**:
  - En `DocumentsController.uploadAttachment` y `ListPreliquidationsHandler`, solo roles globales (`ADMINISTRATION`, `MANAGEMENT`, `EXECUTIVE`) pueden especificar otro `warehouseId`; el resto queda forzado a `actor.warehouseId`.
- **Autenticación del stream SSE (`GET /api/events/stream`)**:
  - Se agregó `POST /api/auth/sse-ticket` (protegido con `AuthGuard`) que emite tickets efímeros de un solo uso (30 s) en `RealtimeEventsService`.
  - `GET /api/events/stream?ticket=...` valida y consume el ticket (retorna `401` si falta, expiró o se reutiliza).
  - `apps/web/src/shared/http/use-realtime-sync.ts` solicita el ticket antes de abrir `EventSource` y renueva ticket al reconectar.
- **SSRF (incluido en A01:2025)**: Sin hallazgos críticos — los `fetch()` del backend usan URLs fijas (Google/Microsoft OAuth y `DOLARAPI_BASE_URL` desde variables de entorno).

### A02:2025 — Security Misconfiguration *(Pendiente)*
- `apps/api/src/main.ts` usa `app.enableCors({ origin: true, credentials: true })` y `helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'cross-origin' } })`.
  - **Recomendación**: Restringir `origin` a una lista blanca (`WEB_PUBLIC_URL`) cuando el despliegue esté estabilizado y definir una CSP adecuada.
- `apps/api/src/config/env.schema.ts` mantiene valores por defecto de desarrollo para `OAUTH_STATE_SECRET` y `DATABASE_URL`.
  - **Recomendación**: Exigir `OAUTH_STATE_SECRET` (≥ 32 caracteres) y `DATABASE_URL` sin defaults en `NODE_ENV=production`.
- `GET /api/health/status` y `GET /api/version` exponen metadatos de entorno/commit/uptime sin autenticación.

### A03:2025 — Software Supply Chain Failures *(Bajo)*
- `pnpm audit --prod` reporta **0 vulnerabilidades conocidas**.
- Lockfile (`pnpm-lock.yaml`) y script `preinstall` forzando `pnpm`.
- **Mejora sugerida**: Fijar digests `@sha256:...` en las imágenes base de `docker/Dockerfile.*` y ejecutar `pnpm audit --prod` en CI.

### A04:2025 — Cryptographic Failures *(Medio-Alto)*
- **Punto fuerte**: `ScryptPasswordHasher` (`N=32768, r=8, p=1`, `timingSafeEqual`) y tokens opacos de 32 bytes almacenados como SHA-256 en PostgreSQL (`auth_sessions`).
- **Pendiente**: `apps/api/src/database/infrastructure/postgres/client/postgres.client.ts` usa `rejectUnauthorized: false` cuando `DATABASE_SSL=true`.
  - **Recomendación**: Activar verificación de certificado (`rejectUnauthorized: true`) y soportar `DATABASE_CA_CERT` si el proveedor usa CA propia.

### A05:2025 — Injection *(Bajo — Corregido)*
- **SQL Injection**: Todas las consultas a PostgreSQL revisadas son parametrizadas (`$1, $2, ...`).
- **Path Traversal**: `LocalDocumentStorageAdapter.safePath` valida que la ruta resuelta permanezca bajo `baseDir`.
- **XSS**: Sin `dangerouslySetInnerHTML`, `innerHTML` ni `eval` en `apps/web/src`.
- **Header Injection en PDFs *(Corregido)***: En `DocumentsController.downloadOfficialPdf` se sanitiza `pdf.fileName` eliminando comillas, `\r`, `\n` y `\` antes de enviarlo en `Content-Disposition`.

### A06:2025 — Insecure Design *(Medio-Alto)*
- **Rate limiting**: No hay `@nestjs/throttler` en `/api/auth/login`, `/api/auth/oauth/*` ni en endpoints de carga/generación de documentos.
- **Auto-registro OAuth**: `OAuthLoginHandler` crea cuentas externas de Google/Microsoft directamente como `CUSTOMS_AGENT` activas; evaluar si en producción deben requerir aprobación previa (`isActive: false`) o lista blanca de dominios.

### A07:2025 — Authentication Failures *(Parcialmente corregido)*
- **Enumeración de cuentas inactivas en login *(Corregido)***: En `apps/api/src/auth/application/commands/login/login.handler.ts` ahora se verifica la contraseña (`mustMatchPassword`) **antes** de validar `mustBeActiveUser`, evitando revelar `403 USER_INACTIVE` a quien no conoce la contraseña.
- **Pendientes**:
  - Verificar `email_verified === true` en Google `userinfo` y vincular el `state` OAuth a una cookie `HttpOnly` de un solo uso para mitigar Login CSRF.
  - Evaluar migración de token en `localStorage` + `#oauth_token=` hacia cookie `HttpOnly; Secure; SameSite=Lax` (manteniendo el token opaco en PostgreSQL) usando un proxy `/api/*` en `apps/web/vercel.json` o dominio propio.

### A08:2025 — Software or Data Integrity Failures *(Mejorado)*
- **Validación de adjuntos *(Corregido)***:
  - `UploadAttachmentRequestSchema` limita `contentBase64` a `14_000_000` caracteres (máx. ~10 MB) antes de decodificar en memoria.
  - `UploadAttachmentHandler` ahora guarda el archivo en disco con una **única extensión canónica** derivada del tipo MIME validado por *magic bytes* (`${warehouseId}/${expedienteId}/${id}.${ext}` con `.pdf`, `.png`, `.jpg`, `.xlsx`), eliminando el riesgo de dobles extensiones en el filesystem.
- **Mejora futura**: Almacenar hash `sha256` por adjunto para verificación de integridad al leer/descargar.

### A09:2025 — Security Logging and Alerting Failures *(Medio)*
- `apps/api/src/main.ts` desactiva el logger del framework NestJS en producción (`: []`).
- `AllExceptionsFilter` omite loguear `ErrorData` en producción asumiendo `@Log()` en todos los handlers, y `AuthGuard` no registra IP/User-Agent en fallos `401`.

### A10:2025 — Mishandling of Exceptional Conditions *(Bajo-Medio)*
- **Punto fuerte**: Manejo estructurado con `Either`, RFC 9457 sin stack traces en respuestas HTTP y rollback del archivo en disco si falla el `INSERT` en `UploadAttachmentHandler`.
- **Pendiente**: Agregar `AbortSignal.timeout(10_000)` a los `fetch()` de `OAuthProviderClient`.
