# Estándar de API Externa HTTP (CQRS estricto, RFC 9110, RFC 9457 y OpenAPI)

Este documento fija el contrato externo de `apps/api`, alineado con los estándares de `HRZN-core` y `template-core-hexagonal`.

## 1. CQRS estricto en la API HTTP

La separación Command / Query se refleja de forma estricta en la interfaz HTTP:

| Tipo | Métodos HTTP | Regla estricta | Respuesta |
| :--- | :--- | :--- | :--- |
| **Query (lectura)** | `GET`, `HEAD` | Seguras e idempotentes. **Cero efectos secundarios.** Nunca mutan estado ni pasan por `domain/`. | `200 OK` con `XxxReadModel` (datos puros; opcionales con `null`). |
| **Command (escritura)** | `POST`, `PUT`, `PATCH`, `DELETE` | 1 endpoint = **1 Command único** despachado al `CommandBus`. No mezcla lecturas de vistas completas. | `201 Created`, `200 OK` (`XxxResponse`) o `204 No Content`. |

- **Controllers delgados:** solo validan boundary HTTP (`@ZodBody`, `@ZodQuery`, `@ZodParam`), mapean si hace falta, despachan al bus y retornan el `Either` crudo.
- **Alcance del payload:** el cliente solo envía lo que aporta; todo dato derivado (correlativos, días en patio, tasa BCV, montos calculados) lo calcula el backend.
- **Validación estricta de entrada:** todos los schemas HTTP usan `z.strictObject` (campos desconocidos → `422`). Los archivos adjuntos (BL, Excel/PDF SENIAT) se validan por presencia, tamaño (`413`) y tipo real (**magic bytes**, no solo extensión).

## 2. Semántica HTTP estricta (RFC 9110)

Los códigos de estado y cabeceras de protocolo siguen **RFC 9110** al pie de la letra:

| Status | Cuándo usarlo | Cabeceras obligatorias / notas |
| :--- | :--- | :--- |
| `200 OK` | Query exitosa o command que devuelve `XxxResponse`. | — |
| `201 Created` | Command que crea un recurso nuevo (`Expediente`, `Container`, `Haulage`, `Preliquidation`). | — |
| `204 No Content` | Command sin cuerpo de respuesta (ej. logout, anulación sin payload). | Sin body. |
| `400 Bad Request` | JSON mal formado (`malformed-json`), query params inválidos (`invalid-query-params`) o solicitud sintácticamente inválida. | `Content-Type: application/problem+json` |
| `401 Unauthorized` | Sin sesión/token o credenciales inválidas. | **`WWW-Authenticate: Bearer`** (o esquema activo). |
| `403 Forbidden` | Actor autenticado sin rol/permiso para la acción (`access-forbidden`). | — |
| `404 Not Found` | Recurso inexistente, ruta inexistente (vía `http-fallback.ts`) o recurso ajeno en portal de agente aduanal (ocultar existencia por ownership). | `type: .../resource-not-found` |
| `405 Method Not Allowed` | Ruta existente invocada con verbo no soportado (vía `http-fallback.ts`). | Cabecera `Allow` + `type: .../method-not-allowed`. |
| `409 Conflict` | Conflicto de estado, duplicado de negocio o `Idempotency-Key` en progreso. | `conflict`, `container-state-conflict`, `idempotency-request-in-progress`. |
| `410 Gone` | Recurso o trámite expirado/cerrado de forma irreversible. | `type: .../gone` o condición específica. |
| `413 Payload Too Large` | Archivo adjunto excede límite configurado. | `type: .../payload-too-large` |
| `422 Unprocessable Entity` | Error de validación Zod o regla de negocio no cumplida. | Incluye `invalid-params: [{ name, reason }]`. |
| `429 Too Many Requests` | Límite de tasa excedido. | **`Retry-After`** cuando el error aporta el tiempo. |
| `500` / `502` / `503` | Fallo interno, upstream externo (DolarApi) o DB no disponible. | `detail` **siempre genérico**, cero datos técnicos/PII. |

## 3. Problem Details (RFC 9457)

Todas las respuestas de error salen con `Content-Type: application/problem+json` y el formato definido en [error-handling.md](error-handling.md).

### Regla del catálogo de `type` (patrón `HRZN-core`)
- El `type` identifica la **condición del problema** (no la entidad), con un catálogo compacto y estable:
  - **Categorías HTTP genéricas:** `bad-request`, `malformed-json`, `invalid-query-params`, `unauthorized`, `access-forbidden`, `resource-not-found`, `method-not-allowed`, `conflict`, `gone`, `validation-error`, `payload-too-large`, `rate-limit-exceeded`, `internal-server-error`, `bad-gateway`, `service-unavailable`.
  - **Condiciones de negocio accionables por el cliente** (solo cuando el frontend debe reaccionar distinto): ej. `container-state-conflict`, `container-legal-abandonment`, `seal-discrepancy-detected`, `idempotency-request-in-progress`, `preliquidation-already-settled`.
- El recurso concreto y los datos descriptivos van en `detail`, `instance` y extensiones (`invalid-params`).

## 4. Idempotencia HTTP

- Los endpoints de escritura críticos (especialmente los operados desde tablets en patio con red nocturna — RNF-02, más pagos y preliquidaciones) aceptan la cabecera **`Idempotency-Key`**.
- Reintentos con la misma clave devuelven la respuesta cacheada en Postgres; si la primera petición aún está en curso, responde `409 idempotency-request-in-progress`.

## 5. Contrato OpenAPI 3.2.0 multi-archivo (`api/`)

Se adopta el patrón `openapi-split` de `HRZN-core`:

```text
apps/api/api/
├── openapi.yaml           # Base: info, servers, tags, securitySchemes, schemas compartidos (ProblemDetails) — tracked
├── openapi-merged.yaml    # Generado por scripts/merge-openapi.mjs — gitignored
├── sistema.yaml           # Health y versión
├── auth.yaml              # Login, logout, usuarios y roles
├── expedientes.yaml       # RF-01 a RF-07
├── containers.yaml        # RF-08 a RF-15
├── haulages.yaml          # RF-16 a RF-19
├── customs-channel.yaml   # RF-20, RF-21
├── yard-services.yaml     # RF-22 a RF-25
└── billing-projection.yaml # RF-26 (Entregable 6)
```

- **Por qué merge plano:** `@nestjs/swagger` solo resuelve `$ref` internos (`#/components/...`), no archivos externos.
- **Solo en desarrollo:** `start:dev` ejecuta `node scripts/merge-openapi.mjs` antes de levantar Nest con `SWAGGER_ENABLED=true`.
- **Producción limpia:** `SWAGGER_ENABLED=false`; `Dockerfile` de producción invoca `pnpm exec nest build` directo sin correr el merge ni copiar `api/` ni `scripts/`.
- **Beneficio monorepo:** `openapi-merged.yaml` sirve también como fuente de verdad para validar/generar contratos tipados en `packages/contracts` para `apps/web`.
- **Endpoints incorporados en completitud RF:** `GET /containers/:id/accrued-charges` (RF-07), `PATCH /containers/:id/bolipuertos-payment` (RF-10), `POST /containers/:id/withdraw` (RF-15), `PATCH /containers/:id/cancel` (RF-04), `GET /haulages/settlement` (RF-19), `POST /customs-channel/positioning/import` (RF-21), `GET/POST /yard-services/catalog` y `PATCH /yard-services/catalog/:serviceId` (RF-22), `GET /yard-services/sealing-acts` (RF-25), `PATCH /preliquidations/tariffs/:tariffId` y `PATCH /preliquidations/:id/cancel` (RF-26).
