# Reglas de Naming, DTOs y Uso de `domain/`

Convenciones adoptadas de `template-core-hexagonal` y `HRZN-core` para que el código sea predecible, legible como lenguaje de negocio y sin capas innecesarias.

## 1. Naming de métodos y Lenguaje Ubicuo

Todo nombre en código, BD, API y UI debe respetar el glosario oficial en [ubiquitous-language.md](ubiquitous-language.md) (ej. `Expediente`, `Container`, `Haulage`, `Preliquidation`, `ServiceSheet`, `ReceiptAct`, `SealingAct`, `Planilla84`, `ExitPass`, `LegalAbandonment` — nunca sinónimos genéricos como `Order` o `Invoice`).

Los pasos privados de `Either.pipe(...)` en un handler deben leerse como una oración de negocio, no como mecánica técnica:

```ts
const result = await loaded.pipe(
  (container) => this.mustBeInYard(container),
  (container) => this.mustNotBeAbandoned(container),
  (container) => this.verifySealAgainstBl(container, command),
  (container) => this.saveContainerReceiptToPostgres(container),
);
```

| Rol | Regla | Ejemplos válidos | Evitar |
| :--- | :--- | :--- | :--- |
| **Guarda (precondición)** | Siempre `must<Condición>` (único verbo) | `mustExist`, `mustBeInYard`, `mustHaveSettledPayment` | `ensure*`, `require*`, `check*` |
| **Acción con destino** | `verbo + objeto + destino` | `writeBlPdfToStorage`, `attachHblToExpediente` | `store`, `attach`, `process`, `persist`, `resolve` |
| **Infra / adaptador** | Describe qué produce | `parseSeniatExcelRows`, `normalizeContainerSiglas` | `handle`, `doParse` |
| **Helper privado** | Describe qué produce | `formatCorrelative`, `sumChargesByCurrency` | `helper`, `utils` |

### Excepción en fronteras
Los métodos que implementan un puerto o contrato de framework conservan su nombre canónico: `execute` (CQRS), `save` / `findById` / `delete` (repositorios), `map` (`IMapper`), `transform` (pipes Nest), `register` / `get` (registries).

## 2. Tabla de nombres de DTOs, Read Models y Archivos

| Tipo | Interfaz / Tipo | Archivo | Carpeta |
| :--- | :--- | :--- | :--- |
| **Read model (query)** | `XxxReadModel` | `xxx.read-model.dto.ts` | `application/dtos/queries/` |
| **Respuesta (command)** | `XxxResponse` | `xxx.response.dto.ts` | `application/dtos/commands/` |
| **Parameter Object (2+ params)** | `XxxProps` | Local en el mismo archivo | `application/commands\|queries/<caso>/` |
| **Boundary (body HTTP)** | `XxxRequestDTO` | `xxx-request.dto.ts` (`z.strictObject`) | `infrastructure/dtos/` |
| **Boundary (query params)** | `GetXxxDTO` | `get-xxx.dto.ts` | `infrastructure/dtos/` |
| **Boundary (path params)** | `XxxParamsDTO` | `xxx.params.dto.ts` | `infrastructure/dtos/` |
| **Entrada de mapper** | `XxxMapperInput` | Local dentro del mapper | `infrastructure/mappers/` |

### Reglas clave de DTOs y tipos
- **Salida centralizada, entrada local:** `XxxResponse` y `XxxReadModel` viven en `application/dtos/`; `XxxProps` vive dentro del command/query.
- **Sufijo `Input` reservado:** solo para `XxxMapperInput`. Un tipo de valor dentro de un command es plano (ej. `UploadedBlFile`, no `UploadedBlFileInput`).
- **Tipos de valor fuera de `infrastructure/dtos/`:** si no es boundary HTTP Zod, va en `application/`.
- **Read models:**
  - Registro no encontrado desde puerto → `Right(undefined)`; el handler decide el `404`.
  - Campo opcional anidado → `null`, no `undefined`.
  - El backend devuelve datos puros (códigos, montos, timestamps, IDs); el frontend arma etiquetas/textos de UI.
- **Identidad (`IdVO`):** todo ID técnico es **UUID v7**, generado en `application/` vía `IIdGenerator`.

## 3. Cuándo SÍ y cuándo NO crear `domain/`

**Hexagonal (puertos + adaptadores + regla de dependencias) es obligatoria en todos los módulos. `domain/` (DDD táctico) es opcional y queda a criterio de quien implemente cada módulo.**

No se impone de antemano qué módulos llevan `domain/`: cada módulo puede arrancar con 2 capas y agregar `domain/` cuando sus reglas lo justifiquen, o nacer con `domain/` si la complejidad ya existe.

- **Criterio para 2 capas (`application/` + `infrastructure/`):**
  - El módulo es un catálogo, CRUD administrativo, proxy externo, infraestructura compartida o solo lectura.
  - Las validaciones caben limpiamente en guardas `must*` dentro del handler, sin necesidad de agregados o value objects vacíos.
- **Criterio para agregar `domain/` (3 capas):**
  1. Invariantes que dependen de varios campos a la vez y deben cumplirse siempre.
  2. Máquinas de estado con transiciones condicionadas.
  3. Cálculos con múltiples reglas variables.

## 4. Fronteras entre módulos

- `core` no contiene entidades ni DTOs de negocio (su única concesión es el catálogo central `CODE_TO_PROBLEM_TYPE` para RFC 9457).
- Los módulos de infraestructura compartida (`exchange-rate`, `documents`, `idempotency`) exponen solo puertos neutrales y **no importan** módulos de negocio.
- Los catálogos viven con su módulo dueño (no en un módulo genérico de "catalogs").
