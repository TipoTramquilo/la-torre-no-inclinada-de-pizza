# Reglas de Arquitectura del Backend (`apps/api`)

Base arquitectónica adoptada de `template-core-hexagonal` + piezas de producción de `HRZN-core`, adaptadas al dominio de Almacén General de Depósito (**AGD — Fondo Negro Primero**).

## 1. Estructura de módulos (Hexagonal)

Cada módulo de negocio vive en `apps/api/src/<modulo>/` y respeta la regla de dependencia `infrastructure → application → domain`:

```text
src/<modulo>/
├── domain/                  # Opcional en CRUDs simples; obligatorio si hay invariantes o máquinas de estado
│   ├── <entidad>.aggregate.ts
│   ├── <vo>.vo.ts
│   └── <regla>.policy.ts
├── application/
│   ├── commands/            # Command + CommandHandler (cambian estado, devuelven Either<ErrorData, T>)
│   ├── queries/             # Query + QueryHandler (solo lectura, read models sin pasar por domain)
│   ├── ports/               # Interfaces de repositorios/servicios externos (I*Repository, I*Provider)
│   ├── authorizers/         # Estrategias IAuthorizer para @Authorize
│   ├── dtos/                # DTOs de respuesta de aplicación
│   └── dependency-tokens/   # Symbols de DI del módulo
└── infrastructure/
    ├── nest-js/             # Controllers, module, guards
    ├── dtos/                # Schemas Zod de entrada (HTTP boundary)
    ├── mappers/             # Request/Response mappers
    └── postgres/            # DAOs con pg crudo + constants/*.postgres-constants.ts
```

### Cuándo usar `domain/` (criterio abierto — ver [naming-and-dtos.md](naming-and-dtos.md))
- **Hexagonal (puertos + adaptadores) es obligatoria en todos los módulos; `domain/` es opcional y queda a criterio de quien implemente cada módulo.**
- Usar **2 capas (`application/` + `infrastructure/`)** cuando las reglas quepan limpiamente en guardas `must*` del handler (catálogos, CRUDs, integraciones o lectura simple).
- Agregar **`domain/` (3 capas)** cuando el módulo requiera invariantes multi-campo, máquinas de estado condicionadas o cálculos con múltiples reglas variables. No crear agregados ni value objects vacíos por inercia.

## 2. Reglas de CQRS (1 Command/Query = 1 Handler único)

**Regla estricta:** cada caso de uso es un **Command** o una **Query** único, en su propia carpeta, con su único Handler registrado en el bus.

```text
application/
├── commands/
│   └── <caso>/
│       ├── <caso>.command.ts   # Inmutable (readonly + Object.freeze(this))
│       └── <caso>.handler.ts   # @Log() + @Authorize() + @Audit() + @CommandHandler()
└── queries/
    └── <caso>/
        ├── <caso>.query.ts     # Inmutable (readonly + Object.freeze(this))
        └── <caso>.handler.ts   # @Log() + @Authorize() + @QueryHandler()
```

- **Prohibido crear servicios monolíticos (`XxxService`) en `application/`** que agrupen múltiples casos de uso (no replicar `dashboard-auth.service.ts` ni `interested.service.ts` de `HRZN-core`; al adoptar lógica de `dashboard-auth`, se separa en commands/queries únicos: `LoginCommand`, `LogoutCommand`, `CreateUserCommand`, `ListUsersQuery`, etc.).
- **Inmutabilidad de Commands y Queries:** 1 parámetro directo en el constructor; 2 o más parámetros mediante interfaz `XxxProps` local en el mismo archivo; siempre `Object.freeze(this)`.
- **Commands (escritura):**
  - Flujo en pasos privados encadenados con `Either.pipe(...)`, guardas nombradas `must*` y acciones `verbo + objeto + destino`.
  - Devuelven un DTO `XxxResponse` en `application/dtos/commands/` (nunca la entidad de dominio).
- **Queries (lectura):**
  - **Nunca** importan ni pasan por `domain/`.
  - Devuelven un `XxxReadModel` en `application/dtos/queries/`.
  - Cuando un registro no existe, el puerto devuelve `Right(undefined)` y el handler decide el `404` (`AppErrorFactory.notFound`).
- **Controllers y contrato HTTP externo ([http-api-standards.md](http-api-standards.md)):** No inyectan handlers, servicios de negocio ni DAOs. CQRS estricto también en HTTP (`GET`/`HEAD` solo Queries sin efectos secundarios; `POST`/`PUT`/`PATCH`/`DELETE` 1 Command único). Validan en el borde con `@ZodBody`/`@ZodQuery`/`@ZodParam` (`z.strictObject`), siguen **RFC 9110** (`WWW-Authenticate`, `Retry-After`, `404`/`405` vía `http-fallback`) y devuelven el `Either` crudo (`ResultInterceptor` + `AllExceptionsFilter` → **RFC 9457** `application/problem+json`).

## 3. Reglas de PostgreSQL (`pg` crudo)

1. **Cliente único:** Todas las consultas pasan por `PostgresClient` (`query` y `transaction`). Ningún módulo instancia `Pool` por su cuenta.
2. **Queries parametrizadas obligatorias:** Usar siempre placeholders `$1, $2, ...`. Prohibido concatenar o interpolar variables en SQL.
3. **Constantes SQL separadas:** Las sentencias SQL viven en `constants/<entidad>.postgres-constants.ts` para mantener los DAOs legibles y auditables.
4. **Transacciones atómicas:** Toda operación multi-tabla usa `PostgresClient.transaction(async (client) => ...)`. Si falla el `ROLLBACK`, la conexión se libera con error para que `pg` la descarte.
5. **Mapeo de errores obligatorio:** Todo método de DAO envuelve el acceso en `try/catch` (o `Either.tryCatchAsync`) y traduce el error con `PostgresErrorMapper`. Nunca dejar escapar un error nativo de `pg`.
6. **Migraciones versionadas:** Todo cambio de esquema va en `docker/migrate/migrations/NNNN-<descripcion>.sql`, ejecutado de forma idempotente antes de levantar la API.

## 4. Multi-almacén (RNF-07)

- Todas las tablas operativas (expedientes, contenedores, acarreos, servicios de patio, preliquidaciones, tarifas, `audit_logs`) incluyen `warehouse_id`.
- Los queries operativos filtran por `warehouse_id` proveniente del contexto autorizado del actor (o del parámetro validado para roles gerenciales/directivos con acceso multi-sede).
- Nunca asumir un único almacén hardcodeado en lógica de dominio o SQL.

## 5. Seguridad y Roles (RNF-03)

Perfiles base del sistema:
1. `CUSTOMS_AGENT` (Agente aduanal — acceso restringido a sus expedientes en el portal).
2. `YARD_STAFF` (Personal de patio — tablets, recepción, verificación de precintos, posicionamiento, servicios).
3. `OPERATIONS` (Operaciones — solicitudes, consolidado SENIAT, semáforo/posicionamiento, acarreos).
4. `ADMINISTRATION` (Administración — actas, relocalización SIDUNEA, tarifario, preliquidación, pagos, Pase de Salida).
5. `MANAGEMENT` (Gerencia — reportes diarios, cortes de transportistas, utilidades, descuentos).
6. `EXECUTIVE` (Directiva — visibilidad consolidada y proyecciones multi-almacén).

- Contraseñas hasheadas con `scrypt` nativo (`node:crypto`), comparación con `timingSafeEqual`.
- Tokens opacos con hash SHA-256 en Postgres.
- El `AuthGuard` carga el actor autenticado en `RequestContext` para que `@Authorize`, `@Audit` y `@Log` lo consuman sin acoplar la aplicación a HTTP.

## 6. Idempotencia, Worker y Contenedores (sin Redis)

- **Sin Redis:** Toda persistencia transaccional y operativa vive en PostgreSQL (sesiones, `audit_logs`, `idempotency_keys`, última tasa BCV en `exchange_rates` + caché en memoria, y `worker_heartbeats`). Tiempo real (RNF-01) vía SSE/WebSockets en Nest.
- **Idempotencia:** Endpoints mutables críticos (recepción en patio desde tablets RNF-02, registro de hitos de acarreo, registro de pagos y emisión de preliquidaciones) soportan `Idempotency-Key` mediante `IdempotencyKeyGuard` + `IdempotencyInterceptor`.
- **Worker (`src/worker.ts`):** Mismo código y misma imagen sin servidor HTTP para tareas `@Cron`/`@Interval`:
  - Corte diario de permanencia en patio: alerta >21 días (RF-12) y paso a Abandono Legal >35 días (RF-13).
  - Refresco diario de tasa oficial BCV (RF-26).
  - Limpieza periódica de `idempotency_keys` expiradas.
- **Docker / Compose (patrón `HRZN-core`):**
  - `Dockerfile` multi-stage (`base` → `builder` → `prod-deps` podado → `runner` sobre Alpine puro con `tini`, `TZ=America/Caracas`, `postgresql-client` y usuario no-root `node`).
  - Las migraciones (`docker/migrate/`) viajan dentro de la imagen; el servicio one-shot `migrate` corre antes que `api` y `worker` (`condition: service_completed_successfully`).
  - `x-podman: in_pod: false`, `security_opt: ['no-new-privileges:true']`, `stop_grace_period: 30s`, healthchecks nativos con `node -e "fetch(...)"` y rotación de logs (`10m` × 3).
  - **Conexión y seguridad de entorno:** `apps/api` se conecta vía `DATABASE_URL` (+ `DATABASE_SSL` o autodetección para Supabase); CORS usa lista blanca formada por `WEB_PUBLIC_URL` y `CORS_ORIGINS` (separados por coma). En producción con OAuth activo, `OAUTH_STATE_SECRET` es obligatorio (≥ 32 caracteres y distinto del valor de desarrollo).

## 7. Convenciones de calidad

- **TypeScript estricto** (`tsc --noEmit` sin errores).
- **Linter/Formatter:** `oxlint --type-aware --max-warnings=0` y `oxfmt`.
- **Testing (Vitest):**
  - Tests unitarios de dominio y handlers construyendo handlers con `new` y puertos fake/mock (sin levantar Nest).
  - Tests e2e contra `AppModule` verificando contratos HTTP y respuestas `application/problem+json`.
- **OpenAPI:** Specs modulares en `apps/api/api/*.yaml` fusionadas en build/start para sincronizar contratos con `apps/web`.
- **Migración consolidada:** `0001-initial-schema.sql` (y su espejo `docker/migrate/supabase-init.sql`) concentra el esquema completo: multi-almacén, auditoría ISO 9001, expedientes/HBL, contenedores (incluyendo `CANCELLED`, `merchandise_type`, soporte Bolipuertos, alerta >21 días y Pase SIDUNEA), acarreos (con `origin` y `scheduled_at`), catálogo gestionable `yard_service_catalog` (con datos iniciales en BD), hojas de servicios (`service_sheets.catalog_service_id` validado contra el catálogo), actas de precintaje, tarifario y preliquidaciones.
