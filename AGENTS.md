# Reglas del Repositorio — Sistema Almacén Logístico (AGD)

Este archivo define las reglas obligatorias para todo código y documentación en `almacen` (proyecto **BYFNP-PRY-01**, Fondo Negro Primero).

## 1. Arquitectura general

- **Monorepo `pnpm`** (`Node >= 26`, `pnpm >= 12`):
  - `apps/api`: Backend NestJS 12 con arquitectura hexagonal, CQRS, `pg` crudo + migraciones SQL, Zod 4, Vitest, `oxlint`, `oxfmt`, `rspack`.
  - `apps/web`: Frontend SPA con **React 19 + Vite + TypeScript + Tailwind CSS v4 + shadcn/ui + TanStack Query/Table + React Hook Form + Zod** (oficina, portal de agente aduanal y vista tablet nocturna para patio — RNF-02).
  - `packages/contracts`: Contratos compartidos (`IProblemDetails`, tipos/schemas Zod y/o cliente OpenAPI).
- **Infraestructura lean (sin Redis):** Solo PostgreSQL como almacén de estado (incluyendo sesiones, `audit_logs`, `idempotency_keys`, tasa BCV y heartbeat del worker). Contenedores y compose basados en el patrón hardened de `HRZN-core`.
- **Multi-almacén desde el día 1 (RNF-07):** Toda tabla y caso de uso operativo debe contemplar `warehouse_id`.
- **Fuera de alcance:** Facturación fiscal, numeración de facturas y contabilidad (responsabilidad del sistema administrativo externo del cliente). Los montos del sistema son preliquidaciones y proyecciones operativas.

## 2. Reglas innegociables del Backend (`apps/api`)

### 2.1 Manejo de errores (PRIORIDAD #1)
Referencia completa: [docs/architecture/error-handling.md](docs/architecture/error-handling.md).

1. **Errores como valores (`Either<ErrorData, T>`):** Dominio, handlers y adaptadores/DAOs **nunca** lanzan excepciones (`throw`) para errores de negocio ni dejan escapar errores nativos de drivers.
2. **Separación estricta por `ErrorLayer`:**
   - `DOMAIN` → `DomainErrorFactory` + `createDomainContext(...)`.
   - `APPLICATION` → `AppErrorFactory` + `createApplicationContext(...)` (`resourceType` en PascalCase singular, ej. `'Container'`, `'Expediente'`).
   - `INFRASTRUCTURE` → Sin factory genérica; **siempre** un mapper (`PostgresErrorMapper`, mapper de DolarApi/FS/PDF) que traduzca el error nativo a `Either.left(ErrorData)`.
3. **Traducción infraestructura → negocio en el handler:** El DAO devuelve el `ErrorData` técnico (`DUPLICATE_RESOURCE_CONSTRAINT`, `FOREIGN_KEY_CONSTRAINT`, etc.); el handler decide si lo traduce a un error de negocio (`409`/`404`/`422`) o lo deja subir como `500`.
4. **Catálogo cerrado (`ErrorCode`):** Todo `code` debe estar registrado en `CODE_TO_PROBLEM_TYPE` (`problem-type.ts`). Códigos no registrados no compilan.
5. **Respuestas HTTP en RFC 9457 (`application/problem+json`):** Todo error sale por `ResultInterceptor` → `AllExceptionsFilter` → `ProblemDetailsMapper`. Validaciones de entrada usan `@ZodBody` / `@ZodQuery` / `@ZodParam` (`HttpProblemException` 422).
6. **Mensajes centralizados y cero fugas de información:**
   - Textos de aplicación en `APPLICATION_ERROR_MESSAGES`; técnicos en `INFRASTRUCTURE_ERROR_MESSAGES`. Prohibido hardcodear strings en handlers o DAOs.
   - **Nunca** exponer al cliente SQLSTATE, tablas, columnas, `native.detail`, stack traces ni `innerError`. En `5xx`, `detail` siempre es genérico.
7. **Niveles de log:** `INFRASTRUCTURE` → `ERROR`; `DOMAIN`, `APPLICATION`, `INTERFACE` → `WARN`. En producción, `@Log()` registra el `errorId` una sola vez.

### 2.2 Aspectos transversales (AOP) e ISO 9001
Referencia completa: [docs/architecture/aspects-and-audit.md](docs/architecture/aspects-and-audit.md).

- Los handlers se decoran con aspectos envueltos por `CqrsBootstrapService` en orden fijo:
  `@Log()` → `@Authorize(...)` → `@Audit(...)` → `handler.execute(...)`.
- **`@Audit(...)` es obligatorio** en todo command que cree, modifique, reasigne, anule, apruebe o liquide entidades operativas (cumplimiento **ISO 9001 — RNF-05 / RF-04**).
- `@Audit(...)` persiste en la tabla **`audit_logs` en Postgres** (con fallback a log `ERROR` estructurado en `stdout` si falla la escritura, para no interrumpir operaciones críticas).

### 2.3 Capas, CQRS estricto (1 Command/Query = 1 Handler) y PostgreSQL crudo
Referencia completa: [docs/architecture/backend-rules.md](docs/architecture/backend-rules.md).

- **Dirección de dependencias:** `infrastructure` → `application` → `domain`. El dominio no importa Nest, HTTP ni `pg`.
- **`domain/` es opcional (Hexagonal es obligatoria):** No crear `domain/` en CRUDs, catálogos o integraciones simples donde las reglas caben en guardas `must*` del handler; usar 2 capas (`application/` + `infrastructure/`). Agregar `domain/` solo ante invariantes multi-campo, máquinas de estado o cálculos complejos.
- **Naming y Lenguaje Ubicuo ([naming-and-dtos.md](docs/architecture/naming-and-dtos.md) + [ubiquitous-language.md](docs/architecture/ubiquitous-language.md)):**
  - Usar siempre el vocabulario oficial del dominio AGD (`Expediente`, `Container`, `Haulage`, `Preliquidation`, `ServiceSheet`, `ReceiptAct`, `SealingAct`, `Planilla84`, `ExitPass`, `SiduneaRelocation`, `LegalAbandonment`). Prohibido inventar sinónimos genéricos (`Order`, `Invoice`, `Ticket`) o términos fiscales/contables fuera de alcance.
  - Guardas siempre `must<Condición>` (nunca `ensure*`/`require*`); acciones con destino `verbo + objeto + destino`; evitar `persist`/`process`/`resolve`.
  - DTOs fijos: `XxxResponse` (`application/dtos/commands/`), `XxxReadModel` (`application/dtos/queries/`), `XxxProps` (local en command/query con 2+ params), `XxxRequestDTO` / `GetXxxDTO` / `XxxParamsDTO` (`infrastructure/dtos/`), `XxxMapperInput` (único uso del sufijo `Input`).
  - IDs técnicos siempre **UUID v7** generados en `application/` vía `IIdGenerator`.
- **Cada Command y cada Query es ÚNICO (prohibido `XxxService` monolítico):**
  - 1 caso de uso = 1 carpeta propia con su Command/Query inmutable (`readonly` + `Object.freeze(this)`) y su único Handler (`application/commands/<caso>/` o `application/queries/<caso>/`).
  - **No** copiar el patrón de servicios multi-método que aparece en algunos módulos de `HRZN-core` (ej. `dashboard-auth.service.ts`, `interested.service.ts`): todo caso de uso entra por `CommandBus` o `QueryBus`.
  - Commands usan pasos privados con `Either.pipe(...)` + guardas `must*` y devuelven `XxxResponse` (nunca la entidad).
  - Queries **nunca** tocan `domain/` y devuelven `XxxReadModel`; un no encontrado viene del puerto como `Right(undefined)` y el handler decide el `404`.
- **Controllers delgados y CQRS estricto en HTTP ([http-api-standards.md](docs/architecture/http-api-standards.md)):** `GET`/`HEAD` son Queries puras (cero efectos secundarios); `POST`/`PUT`/`PATCH`/`DELETE` son Commands únicos (`1 endpoint = 1 Command`). Semántica **RFC 9110** (`WWW-Authenticate`, `Retry-After`, `404`/`405` vía `http-fallback`), errores **RFC 9457** (`application/problem+json` con `type` por condición, no por entidad) y **OpenAPI 3.2.0** multi-archivo (`api/*.yaml`).
- **`pg` crudo aislado:** Todo SQL vive en `infrastructure/postgres/` con constantes SQL separadas, parámetros posicionales (`$1, $2...`, prohibido interpolar valores) y transacciones mediante `PostgresClient.transaction(...)`.
- **Migraciones SQL:** Todo cambio de esquema se versiona en `docker/migrate/migrations/` (orden correlativo `0001-...sql`).
- **Idempotencia:** Operaciones críticas de escritura (tablets en patio RNF-02, pagos, preliquidaciones) soportan `Idempotency-Key`.

## 3. Harness de Documentación y Cero Dead Code (OBLIGATORIO)

Referencia completa: [docs/architecture/doc-sync-harness.md](docs/architecture/doc-sync-harness.md).

- **Sincronización de documentación:** Antes de cerrar cualquier tarea, commit o PR, todo agente o desarrollador **debe** verificar si sus cambios impactan contratos, errores, aspectos, migraciones, variables de entorno, stack o términos de negocio y actualizar el `.md` / `.yaml` correspondiente en la misma entrega.
- **Borrar siempre Dead Code:** Prohibido dejar código muerto, archivos huérfanos, exports/imports/variables sin uso, handlers/rutas sin registrar, código comentado "por si acaso" o restos de los repos de referencia (`src/example/`, Redis, Oracle, dominio de seguros). Todo código reemplazado o sin uso se elimina en el mismo commit/PR.
- **Verificación automatizada:** Ejecutar `node scripts/check-doc-sync.mjs --strict` + `oxlint --type-aware --max-warnings=0` (+ `knip` una vez montado el monorepo) en `pre-push` y CI. Solo se permite omitir doc-sync en refactors internos puros mediante `[docs-skip: <motivo>]`.

## 4. Documentación de referencia

- [Reglas del Backend](docs/architecture/backend-rules.md)
- [Reglas y Stack del Frontend](docs/architecture/frontend-rules.md)
- [Estándar de API Externa HTTP (CQRS, RFC 9110/9457, OpenAPI)](docs/architecture/http-api-standards.md)
- [Manejo de Errores](docs/architecture/error-handling.md)
- [Naming, DTOs y uso de `domain/`](docs/architecture/naming-and-dtos.md)
- [Lenguaje Ubicuo (Glosario AGD)](docs/architecture/ubiquitous-language.md)
- [Aspectos y Auditoría ISO 9001](docs/architecture/aspects-and-audit.md)
- [Monorepo y Reutilización](docs/architecture/monorepo-and-reuse.md)
- [Harness de Sincronización de Documentación](docs/architecture/doc-sync-harness.md)
