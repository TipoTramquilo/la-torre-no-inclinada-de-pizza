# Monorepo y Plan de Reutilización

Este documento define la estructura del monorepo front + back para `almacen` (**BYFNP-PRY-01**), qué se reutiliza de los repositorios existentes y el mapa de módulos del negocio.

## 1. Estructura objetivo del Monorepo (`pnpm`)

```text
almacen/
├── AGENTS.md                   # Reglas operativas del repositorio
├── pnpm-workspace.yaml         # apps/*, packages/*
├── package.json                # Scripts raíz, husky, commitlint, oxlint, oxfmt
├── .oxlintrc.json
├── .oxfmtrc.json
├── docker/
│   ├── Dockerfile.api          # Multi-stage hardened (patrón HRZN-core: alpine + tini + non-root + /migrate)
│   ├── Dockerfile.api.dev      # Hot reload + Swagger + debug
│   ├── Dockerfile.web          # Build estático / runtime del frontend
│   ├── docker-compose.dev.yaml # postgres, migrate, api, worker, web (sin Redis)
│   ├── docker-compose.yaml     # Producción/staging parametrizado por APP_ENV (Podman & Docker)
│   └── migrate/                # 01-app-role.sh, 02-migrations.sh, run.sh, migrations/
├── docs/
│   └── architecture/           # Reglas, manejo de errores, aspectos/ISO 9001
├── apps/
│   ├── api/                    # Backend NestJS 12 hexagonal + pg crudo + worker
│   └── web/                    # Frontend SPA (React 19 + Vite + Tailwind v4 + shadcn/ui + TanStack Query/Table + RHF + Zod)
└── packages/
    └── contracts/              # IProblemDetails, enums/tipos y schemas Zod compartidos
```

## 2. Qué se toma de cada repositorio de referencia

### Desde `template-core-hexagonal` (base limpia)
- `src/core/` completo (CQRS, `Either`/`Optional`, errores RFC 9457, aspectos `@Log` y `@Authorize`, pipes Zod, interceptores y filtros).
- `src/config/` (validación de variables de entorno con Zod).
- Configuración de calidad: `oxlint`, `oxfmt`, `vitest`, `rspack`, `husky`, `commitlint`.

### Desde `HRZN-core` (piezas probadas en producción)
- **Extensiones del core:** `error-tokens.ts`, `health-check.service.ts`, `worker-heartbeat.ts`.
- **PostgreSQL crudo:** `PostgresClient` (pool + `transaction`), `PostgresErrorMapper`, y estructura de migraciones `docker/migrate/`.
- **Autenticación y roles (`dashboard-auth`):** Se reutilizan la criptografía (`scrypt` nativo + `timingSafeEqual`), tokens opacos en Postgres, guards y decoradores, **refactorizados a CQRS estricto** (cada operación como Command/Query + Handler único, sin `DashboardAuthService` monolítico) y adaptados a los 6 perfiles de `almacen` (RNF-03).
- **Docker y Compose maduros (`docker/`):**
  - `Dockerfile` multi-stage: `prod-deps` podado (sin `.map`/`.d.ts`/`tests`/`docs`), `runner` sobre Alpine puro + binario `node` + `tini` + `TZ=America/Caracas` + `postgresql-client` + usuario no-root `node`.
  - Migraciones empaquetadas en `/migrate` dentro de la misma imagen para que código y esquema siempre sean el mismo artefacto.
  - `docker-compose.yaml` con `x-podman: in_pod: false`, `no-new-privileges:true`, `stop_grace_period: 30s`, healthchecks con `fetch` nativo de Node y rotación de logs (`10m` × 3).
- **Tasa BCV (`exchange-rate`):** `DolarApiExchangeRateAdapter` adaptado para persistir última tasa conocida en Postgres (`exchange_rates`) + caché en memoria, **sin Redis** (soporte Bs/USD — RF-26).
- **Worker (`src/worker.ts`):** Misma imagen sin HTTP para crons diarios (alertas 21d RF-12, Abandono Legal 35d RF-13, refresco BCV, limpieza de idempotencia) con heartbeat en Postgres o archivo local (sin `ioredis`).
- **Idempotencia (`src/idempotency`):** `IdempotencyKeyGuard` + `IdempotencyInterceptor` (clave para tablets en patio — RNF-02).
- **PDF y Storage (patrón de `policies/infrastructure/pdf` y `storage`):** Generación de formatos oficiales con `pdf-lib` (RNF-04) y almacenamiento de adjuntos tras puerto `IDocumentStorage`.
- **OpenAPI modular (`api/*.yaml` + `scripts/merge-openapi.mjs`):** Contrato único para consumo desde `apps/web`.

### Qué NO se trae de `HRZN-core`
- **Redis (`ioredis` y `database/infrastructure/redis/`):** Innecesario para el alcance actual; todo estado, caché de tasa BCV, sesiones, idempotencia y heartbeat viven en PostgreSQL (o memoria para caché ligera).
- Módulos de negocio de seguros (`policies`, `quotes`, `vehicles`, `customers`, `geography`, `interested`, `payments`, `horizonte-external-api`, `batch-911`, `content`, `client-auth`, `bridge`) ni adaptadores Oracle.

## 3. Mapa de módulos del Backend (`apps/api/src/`)

> **Nota:** La decisión de incluir o no `domain/` en cada módulo queda a criterio de quien lo implemente según los criterios de [naming-and-dtos.md](naming-and-dtos.md) (invariantes multi-campo, máquinas de estado o cálculos complejos).

| Módulo | Cobertura RF/RNF | Responsabilidad principal |
| :--- | :--- | :--- |
| `core` | Transversal | CQRS, `Either`/`Optional`, `IdVO` (UUID v7), RFC 9457, `@Log`, `@Authorize`, `@Audit`, `RequestContext`, health. |
| `database` | Transversal | `PostgresClient`, `PostgresErrorMapper`, `AuditLogRepository`. |
| `auth` | RNF-03 | Usuarios, 6 roles, sesiones `scrypt`, `AuthGuard`, `RequestContext.setActor` (commands/queries únicos). |
| `warehouses` | RNF-07, RNF-06 | Catálogo y configuración por almacén/sede y reglas parametrizables. |
| `idempotency` | RNF-02 | Control de `Idempotency-Key` en Postgres para tablets/operaciones críticas. |
| `exchange-rate` | RF-26 | Puerto neutral `IExchangeRateProvider` (DolarApi + última tasa en Postgres + caché en memoria). |
| `documents` | RF-01, RNF-04 | Adjuntos (carta + BL) y generador de PDFs imprimibles (Actas, Hoja ISO 9001, Pases). |
| `customs-channel` | RF-20, RF-21 | Semáforo aduanero (verde/amarillo/rojo) e importación Excel/PDF SENIAT para lista de posicionamiento. |
| `expedientes` | RF-01 a RF-07 | Solicitudes, correlativo, MBL/HBL, consolidado SENIAT, trámite, portal de consulta. |
| `containers` | RF-08 a RF-15 | Ingreso, verificación siglas/precinto, incidencias, Acta de Recepción, SIDUNEA, 21/35d, Pase de Salida y retiro. |
| `haulages` | RF-16 a RF-19 | Acarreos (propio/tercero), 4 hitos, reporte diario y liquidación/corte semanal. |
| `yard-services` | RF-22 a RF-25 | Catálogo de servicios (propios/terceros), Hoja de Servicios ISO 9001 (3 firmas) y Acta de Precintaje. |
| `billing-projection` | RF-26 (Entregable 6) | Tarifario Bs/USD, preliquidación, mora >21d, descuentos, registro de pagos, costos y balance proyectado. |
