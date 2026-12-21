# Harness de Sincronización de Documentación

La documentación en `almacen` es **parte del entregable, no un anexo opcional**. Todo cambio de código que altere contratos, reglas, errores, esquema o infraestructura **debe actualizar su documentación en el mismo commit/PR**.

## 1. Matriz de disparadores (Si cambias X → revisa/actualiza Y)

| Área modificada en código | Documentación / contrato que debe actualizarse |
| :--- | :--- |
| `apps/api/src/core/errors/problem-type.ts` o `contracts/` de errores | [error-handling.md](error-handling.md) y `apps/api/api/openapi.yaml` (`ProblemDetails`) |
| `apps/api/src/core/application/aspects/` o `CqrsBootstrapService` | [aspects-and-audit.md](aspects-and-audit.md) |
| Cualquier `*.controller.ts` o `infrastructure/dtos/*.dto.ts` | `apps/api/api/<modulo>.yaml` (OpenAPI) y, si aplica, [http-api-standards.md](http-api-standards.md) |
| Nuevo módulo en `apps/api/src/<modulo>/` o `apps/web/src/features/<modulo>/` | [monorepo-and-reuse.md](monorepo-and-reuse.md) y [ubiquitous-language.md](ubiquitous-language.md) (si introduce términos) |
| Nuevos términos, estados o reglas de negocio (o acuerdos D03–D08) | [ubiquitous-language.md](ubiquitous-language.md) |
| `apps/api/src/config/env.schema.ts` | `.env.template` y `docker/docker-compose*.yaml` |
| `docker/Dockerfile*`, `docker/docker-compose*.yaml` o `docker/migrate/` | [backend-rules.md](backend-rules.md) y [monorepo-and-reuse.md](monorepo-and-reuse.md) |
| Cambios en stack, convenciones de UI o cliente HTTP en `apps/web` | [frontend-rules.md](frontend-rules.md) |
| Cambios en reglas globales de arquitectura, naming o CQRS | [AGENTS.md](../../AGENTS.md), [backend-rules.md](backend-rules.md) y [naming-and-dtos.md](naming-and-dtos.md) |

## 2. Verificación automática (`scripts/check-doc-sync.mjs`)

El repositorio incluye el script [scripts/check-doc-sync.mjs](../../scripts/check-doc-sync.mjs) (Node puro, sin dependencias) para detectar desincronizaciones automáticamente:

```bash
# Modo informativo (compara cambios locales / staged / contra origin/main)
node scripts/check-doc-sync.mjs

# Modo estricto para CI o pre-push (sale con código 1 si falta actualizar docs)
node scripts/check-doc-sync.mjs --strict

# Comparar contra una rama base específica
node scripts/check-doc-sync.mjs --base main --strict
```

### Cuándo NO aplica actualizar documentación
Si el cambio es un refactor interno puro que no altera contratos, errores, esquema, variables de entorno ni comportamiento visible:
- En un PR/commit manual, incluir `[docs-skip: <motivo>]` en el mensaje del commit o pasar `--allow-skip` si el mensaje lo justifica.
- Para agentes: verificar explícitamente cada fila de la matriz antes de responder al usuario y actualizar los `.md`/`.yaml` afectados en la misma tarea.

## 3. Política de Cero Dead Code (OBLIGATORIA)

El mismo harness exige mantener el repositorio libre de código muerto en todo momento:

- **Borrar inmediatamente, nunca comentar:** si una función, archivo, DTO, puerto, adaptador, ruta o tabla deja de usarse, se elimina en el mismo commit/PR. El historial vive en `git`, no en código comentado.
- **Cero residuos de templates o `HRZN-core`:** no dejar `src/example/`, adaptadores de Redis (`ioredis`), Oracle ni referencias a seguros/pólizas.
- **Chequeos automáticos obligatorios en `pre-push` y CI:**
  1. `node scripts/check-doc-sync.mjs --strict` (verifica sincronización de docs + residuos prohibidos de template/HRZN).
  2. `oxlint --type-aware --max-warnings=0` (detecta imports, variables y ramas sin uso).
  3. `knip` (al montar el monorepo, `pnpm dead-code`: detecta archivos huérfanos, exports sin uso y dependencias muertas en `package.json`).
