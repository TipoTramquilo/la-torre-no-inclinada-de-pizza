# Manejo de Errores — Especificación Obligatoria

El manejo de errores es una regla de primer orden en `almacen`. Todo error debe ser **tipado, trazable, seguro (cero fuga de detalles técnicos o PII) y uniforme** en formato **RFC 9457 (`application/problem+json`)**.

## 1. Principio fundamental: Errores como valores (`Either`)

- El dominio, los casos de uso (`application/`) y los adaptadores (`infrastructure/`) **no usan `throw`** para comunicar fallos. Devuelven `Either<ErrorData, T>`.
- Las únicas excepciones que se lanzan intencionalmente son:
  1. Validación de borde HTTP (`@ZodBody`, `@ZodQuery`, `@ZodParam`) → lanza `HttpProblemException` (422).
  2. `ResultInterceptor` → recibe `Either.left(errorData)` desde el controller y lanza ese `ErrorData` para que `AllExceptionsFilter` construya la respuesta HTTP.

```mermaid
flowchart TD
    C["Controller devuelve Either"] --> I["ResultInterceptor"]
    I -->|Right| R["Respuesta HTTP 2xx"]
    I -->|Left| L["Lanza ErrorData"] --> F["AllExceptionsFilter"]
    V["Pipe Zod lanza HttpProblemException"] --> F
    U["Excepción inesperada"] -->|500 genérico| F
    F --> PD["application/problem+json (RFC 9457)"]
```

## 2. Modelo `ErrorData` y las 3 capas (`ErrorLayer`)

```ts
export enum ErrorLayer {
  DOMAIN = 'DOMAIN',
  APPLICATION = 'APPLICATION',
  INTERFACE = 'INTERFACE',
  INFRASTRUCTURE = 'INFRASTRUCTURE',
}
```

| Capa | Cómo se construye | Nivel de log | Expone `detail` al cliente | Ejemplo en `almacen` |
| :--- | :--- | :--- | :--- | :--- |
| **`DOMAIN`** | `DomainErrorFactory` + `createDomainContext` | `WARN` | Sí | Precinto físico no coincide o contenedor en Abandono Legal no acepta cargos adicionales. |
| **`APPLICATION`** | `AppErrorFactory` + `createApplicationContext` | `WARN` | Sí | Expediente no encontrado (404), contenedor ya retirado (409), rol sin permiso (403). |
| **`INTERFACE`** | Pipes Zod / `HttpProblemException` | `WARN` | Sí (`invalid-params`) | Siglas de contenedor con formato inválido o JSON mal formado (400/422). |
| **`INFRASTRUCTURE`** | Mapper dedicado (`PostgresErrorMapper`, etc.) | `ERROR` | **NO** (si llega a 5xx es genérico) | Timeout de Postgres, violación de constraint `23505`, fallo de DolarApi o disco lleno. |

### Reglas de contexto
- **`IDomainErrorContext`**: `domainObjectType` (ej. `'Container'`), `domainObjectKind` (`'AggregateRoot' | 'Entity' | 'ValueObject' | 'DomainService'`), `domainObjectId`, `operation`.
- **`IApplicationErrorContext`**: `resourceType` en **PascalCase singular** (ej. `'Expediente'`, `'Container'`, `'Haulage'`, `'Preliquidation'`, `'ServiceSheet'`), `resourceTargetId` (ID o clave natural documentada), `operation`, `actorId`.
- **`IInfrastructureErrorContext`**: `adapterName`, `portName`, `operation`, `module`, `metadata` (ej. `postgresCode`, `constraint`, nunca expuesto al cliente).

## 3. Flujo obligatorio: Infraestructura → Aplicación

Un error de infraestructura **nunca** se expone directo al cliente como error de negocio ni escapa sin mapear:

```mermaid
sequenceDiagram
  participant PG as PostgreSQL (pg)
  participant DAO as PostgresDAO (infrastructure)
  participant H as CommandHandler (application)
  participant C as Cliente (web / tablet)

  PG-->>DAO: Error nativo (SQLSTATE 23505)
  DAO->>DAO: PostgresErrorMapper.toErrorData(err, ctx)
  DAO-->>H: Either.left(ErrorData[INFRASTRUCTURE, DUPLICATE_RESOURCE_CONSTRAINT])
  H->>H: Evalúa code/constraint -> decide si es negocio o 500
  H-->>C: Either.left(AppErrorFactory.conflict(...)) -> 409 Problem Details
```

### Ejemplo práctico (DAO → Handler)
- En el DAO:
  ```ts
  return Either.tryCatchAsync(
    () => this.db.query(SQL.INSERT_EXPEDIENTE, [...]),
    (error) => this.pgErrorMapper.toErrorData(error, ctx),
  );
  ```
- En el Handler:
  ```ts
  if (saved.isLeft()) {
    const err = saved.getLeft();
    if (err.code === 'DUPLICATE_RESOURCE_CONSTRAINT') {
      return Either.left(
        AppErrorFactory.conflict(
          createApplicationContext('createExpediente', {
            resourceType: 'Expediente',
            resourceTargetId: command.correlative,
          }),
          APPLICATION_ERROR_MESSAGES.EXPEDIENTE_ALREADY_EXISTS(command.correlative),
        ),
      );
    }
    return saved; // sube como INFRASTRUCTURE -> 500 genérico al cliente + log ERROR
  }
  ```

## 4. Mapeo de PostgreSQL (`PostgresErrorMapper`)

Se adopta el mapper de `HRZN-core` con traducción estricta de SQLSTATE:
- `23505` → `DUPLICATE_RESOURCE_CONSTRAINT` (sin exponer `native.detail` porque trae datos/PII).
- `23503` → `FOREIGN_KEY_CONSTRAINT`.
- `23502` / `23514` → `DB_SCHEMA_VALIDATION` (sin exponer nombres de columnas ni constraints en `message`).
- `40001` → `DB_CONCURRENCY_CONFLICT`.
- `08*` / `57P01` / `57014` / errores de socket (`ECONNREFUSED`, `ETIMEDOUT`, etc.) → `DB_CONNECTION_ERROR`.

## 5. Catálogo cerrado de `ErrorCode` y RFC 9457

- `ErrorCode` se deriva directamente de las claves de `CODE_TO_PROBLEM_TYPE` en `core/errors/problem-type.ts`. **Si un código no está en el catálogo, TypeScript falla la compilación.**
- Cada entrada mapea a `{ type, title, status }` en `PROBLEM_CATALOG`.
- Formato único de respuesta HTTP (`Content-Type: application/problem+json`):

```json
{
  "type": "https://agd.negroprimero.local/errors/container-state-conflict",
  "title": "Conflict",
  "status": 409,
  "detail": "El contenedor MSKU1234567 ya fue retirado y no admite nuevos servicios de patio.",
  "instance": "/api/containers/MSKU1234567/services"
}
```

Para validaciones (422), incluir siempre `invalid-params`:

```json
{
  "type": "https://agd.negroprimero.local/errors/validation-error",
  "title": "Unprocessable Entity",
  "status": 422,
  "detail": "Los datos enviados no son válidos.",
  "instance": "/api/expedientes",
  "invalid-params": [
    { "name": "masterBl", "reason": "El número de Master BL es obligatorio." }
  ]
}
```

## 6. Contratos de mensajes centralizados

- `core/errors/contracts/application/application-error-messages.ts` → `APPLICATION_ERROR_MESSAGES` (mensajes en español claros para el usuario final).
- `core/errors/contracts/infrastructure/infrastructure-error-messages.ts` → `INFRASTRUCTURE_ERROR_MESSAGES` (mensajes técnicos para logs internos).
- **Prohibido** escribir textos literales de error en handlers o DAOs; siempre referenciar la clave tipada del contrato.
- **Dominio:** puede definir mensajes en el propio agregado/VO cuando la regla es específica de esa entidad.

## 7. Checklist obligatorio antes de hacer PR / commit

- [ ] Ningún `throw new Error(...)` o `throw new BadRequestException(...)` en `domain/`, `application/` o DAOs.
- [ ] Todo método de DAO atrapa excepciones con `PostgresErrorMapper`.
- [ ] Ningún mensaje al cliente contiene SQLSTATE, nombres de tabla/columna, stack trace o PII.
- [ ] Todo nuevo `ErrorCode` está registrado en `CODE_TO_PROBLEM_TYPE` y `PROBLEM_CATALOG`.
- [ ] Todo nuevo mensaje de aplicación/infraestructura está en su contrato centralizado.
- [ ] Hay test unitario cubriendo al menos el camino `Either.left(...)` principal del handler.

### Mensajes añadidos en completitud RF (consolidados en `0001-initial-schema.sql`)

- **Contenedores (`RF-04`, `RF-10`, `RF-14`, `RF-15`):** `CONTAINER_PAYMENT_REQUIRED_FOR_EXIT`, `CONTAINER_MUST_BE_RELEASED_FOR_WITHDRAWAL`, `CONTAINER_CANNOT_CANCEL_IN_STATE`, `CONTAINER_MUST_BE_RECEIVED_FOR_BOLIPUERTOS`.
- **Posicionamiento (`RF-21`):** `POSITIONING_FILE_UNPROCESSABLE` (reporta archivos Excel `.xlsx`, PDF escaneado o formatos sin siglas procesables).
- **Catálogo de servicios de patio (`RF-22`):** `YARD_SERVICE_CATALOG_NOT_FOUND`, `YARD_SERVICE_CATALOG_ALREADY_EXISTS`.
- **Tarifario y Preliquidaciones (`RF-26`):** `TARIFF_RATE_NOT_FOUND`, `TARIFF_RATE_ALREADY_EXISTS`, `PRELIQUIDATION_ALREADY_CANCELLED`, `PRELIQUIDATION_CANNOT_CANCEL_SETTLED`.
