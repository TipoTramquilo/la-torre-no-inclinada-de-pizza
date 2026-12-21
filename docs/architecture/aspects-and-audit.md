# Aspectos Transversales (AOP) y Auditoría ISO 9001

El backend adopta el modelo de aspectos de `template-core-hexagonal`: decoradores declarativos de metadata en los handlers que `CqrsBootstrapService` envuelve una sola vez al arrancar la aplicación.

## 1. Los 3 aspectos del Core

| Aspecto | Decorador | Responsabilidad | Destino |
| :--- | :--- | :--- | :--- |
| **Logging** | `@Log()` | Mide duración, registra éxito/error, `errorId`, capa y metadata sanitizada. | `stdout` (logs del contenedor) |
| **Autorización** | `@Authorize(Strategy)` | Ejecuta estrategia `IAuthorizer` usando `RequestContext` (rol, `warehouseId`, ownership) antes del handler. | Corta ejecución con `Either.left(403/404)` |
| **Auditoría ISO 9001** | `@Audit(options)` | Registra trazabilidad inmutable de quién hizo cada cambio o corrección (**RNF-05 / RF-04**). | Tabla `audit_logs` en PostgreSQL |

## 2. Orden fijo de envoltura

El orden lo impone `CqrsBootstrapService` (independiente del orden en que se escriban los decoradores):

```text
@Log()               ← 1. Más externo: mide tiempo total y registra cualquier fallo (auth, negocio o infra)
  └─ @Authorize()    ← 2. Si no tiene permiso, corta aquí (no ejecuta negocio ni audita mutación)
       └─ @Audit()   ← 3. Ejecuta handler y persiste el evento de auditoría en Postgres
            └─ handler.execute(command)  ← 4. Solo lógica de negocio
```

### Ejemplo de uso en un CommandHandler

```ts
@Log()
@Authorize(OperationsOrAdminAuthorizer)
@Audit({
  action: 'CONTAINER_REASSIGNED',
  resourceType: 'Container',
  resourceIdFrom: (cmd: ReassignContainerCommand) => cmd.containerId,
})
@CommandHandler(ReassignContainerCommand)
export class ReassignContainerHandler {
  public async execute(command: ReassignContainerCommand): Promise<Either<ErrorData, void>> {
    // Solo lógica de negocio
  }
}
```

## 3. Diseño de `@Audit(...)` en PostgreSQL (ISO 9001 — RNF-05)

### Por qué en PostgreSQL y no solo en logs del contenedor
- Los logs de contenedor rotan y se pierden al recrear/redeployar contenedores.
- Bajo **ISO 9001 (RNF-05)** y **RF-04** (modificación/reasignación/anulación de contenedores en expedientes), Gerencia, Operaciones y auditores necesitan consultar el historial de cambios por expediente, contenedor, usuario y fecha directamente desde el sistema.
- Al vivir como aspecto sobre el bus CQRS, **audita por igual** acciones disparadas por HTTP (oficina/portal/tablets) y acciones automáticas del Worker (ej. paso a *Abandono Legal >35 días* en **RF-13** con `actor_type = 'SYSTEM'`).

### Esquema base sugerido (`audit_logs`)

```sql
CREATE TABLE audit_logs (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  occurred_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  warehouse_id    UUID NULL,
  actor_type      TEXT NOT NULL CHECK (actor_type IN ('USER', 'SYSTEM')),
  actor_id        UUID NULL,
  actor_role      TEXT NULL,
  action          TEXT NOT NULL,          -- ej. 'EXPEDIENTE_CREATED', 'CONTAINER_REASSIGNED'
  resource_type   TEXT NOT NULL,          -- PascalCase singular: 'Expediente', 'Container'
  resource_id     TEXT NULL,
  outcome         TEXT NOT NULL CHECK (outcome IN ('SUCCESS', 'FAILURE')),
  error_code      TEXT NULL,              -- ErrorData.code si outcome = 'FAILURE'
  correlation_id  TEXT NULL,              -- RequestContext correlationId
  payload         JSONB NOT NULL DEFAULT '{}'::jsonb  -- Command sanitizado (sin passwords/tokens)
);

CREATE INDEX idx_audit_logs_resource ON audit_logs (resource_type, resource_id, occurred_at DESC);
CREATE INDEX idx_audit_logs_warehouse_date ON audit_logs (warehouse_id, occurred_at DESC);
CREATE INDEX idx_audit_logs_actor ON audit_logs (actor_id, occurred_at DESC);
```

### Reglas del aspecto `@Audit`
1. **Sanitización obligatoria:** Antes de guardar `payload`, se eliminan/enmascaran campos sensibles (`password`, `token`, `secret`, `authorization`, `cookie`).
2. **Solo lectura no se audita por defecto:** `@Audit` aplica a `CommandHandler` (mutaciones). Queries sensibles (ej. descargas masivas) son opcionales.
3. **Resiliencia (política de fallback):** Si el `INSERT` en `audit_logs` falla por un problema transitorio de DB, el aspecto **no** tumba una operación de negocio ya completada: registra un log nivel `ERROR` estructurado (`event: 'AUDIT_PERSISTENCE_FAILED'`) en `stdout` con el evento completo para recuperación/alerta.
   - *(Excepción opcional)*: Se puede habilitar `strict: true` en `@Audit` para operaciones donde el registro de auditoría sea bloqueante por política.
4. **Inmutabilidad:** Ningún endpoint ni servicio puede hacer `UPDATE` o `DELETE` sobre `audit_logs`.

## 4. Qué comandos deben llevar `@Audit` obligatoriamente
- Creación/modificación de expedientes, solicitudes consolidadas y trámite SENIAT (RF-01 a RF-05).
- Ingreso, discrepancias de precinto, Acta de Recepción, relocalización SIDUNEA, cambios de estatus (21/35d) y Pase de Salida / retiro (RF-08 a RF-15).
- Registro y cierre de acarreos y liquidación a transportistas (RF-16 a RF-19).
- Registro de canal del semáforo y carga de lista de posicionamiento SENIAT (RF-20, RF-21).
- Catálogo de servicios, Hoja de Servicios y Acta de Precintaje (RF-22 a RF-25).
- Cambios en tarifario, preliquidación, descuentos autorizados y registro de pagos (RF-26 / Entregable 6).
- Gestión de usuarios y roles (RNF-03).
