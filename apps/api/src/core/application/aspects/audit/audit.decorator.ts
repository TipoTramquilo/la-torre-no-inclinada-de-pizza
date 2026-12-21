import { Either } from '../../../types';
import { ErrorData, ErrorLayer } from '../../../errors';
import { RequestContext } from '../../../infrastructure/context/request-context';
import type { ILogger } from '../log/logger.interface';
import type { IIdGenerator } from '../../ports/i-id-generator.interface';
import type { AuditLogEntry, IAuditLogRepository } from './audit-log.repository.port';

export const AUDIT_METADATA = Symbol('AUDIT_METADATA');

export interface AuditOptions<TCommand = unknown> {
  /** Acción canónica en SCREAMING_SNAKE_CASE, ej. 'EXPEDIENTE_CREATED', 'CONTAINER_REASSIGNED'. */
  action: string;
  /** Entidad en PascalCase singular (Lenguaje Ubicuo), ej. 'Expediente', 'Container'. */
  resourceType: string;
  /** Extractor opcional del ID del recurso afectado desde el command. */
  resourceIdFrom?: (command: TCommand) => string | null | undefined;
  /** Extractor opcional del warehouseId cuando no proviene del RequestContext (ej. Worker). */
  warehouseIdFrom?: (command: TCommand) => string | null | undefined;
  /** Si es true, un fallo al persistir en `audit_logs` aborta y devuelve Either.left. Default: false (fallback a stdout). */
  strict?: boolean;
}

const SENSITIVE_KEY_PATTERN =
  /password|passwd|secret|token|authorization|cookie|credential|api[-_]?key|private[-_]?key/i;

const MAX_SANITIZE_DEPTH = 4;

/**
 * Sanitiza recursivamente el payload del command antes de persistirlo en `audit_logs`.
 * Elimina/enmascara credenciales, tokens y objetos no serializables (Buffer, funciones).
 */
export function sanitizeAuditPayload(value: unknown, depth = 0): Record<string, unknown> {
  if (value === null || value === undefined || typeof value !== 'object') {
    return {};
  }

  const sanitized = sanitizeValue(value, depth);
  if (sanitized !== null && typeof sanitized === 'object' && !Array.isArray(sanitized)) {
    return sanitized as Record<string, unknown>;
  }
  return {};
}

function sanitizeValue(value: unknown, depth: number): unknown {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (value instanceof Date) return value.toISOString();
  if (Buffer.isBuffer(value) || value instanceof Uint8Array) {
    return `[Binary:${value.byteLength}B]`;
  }
  if (depth >= MAX_SANITIZE_DEPTH) {
    return '[Truncated]';
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (typeof val === 'function') continue;
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = sanitizeValue(val, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

/**
 * Decorador declarativo de auditoría ISO 9001 (RNF-05 / RF-04).
 * Marca un CommandHandler para que `CqrsBootstrapService` lo envuelva
 * en orden fijo: `@Log()` -> `@Authorize(...)` -> `@Audit(...)` -> `handler.execute(...)`.
 */
export function Audit<TCommand = unknown>(options: AuditOptions<TCommand>): ClassDecorator {
  return (target) => {
    Reflect.defineMetadata(AUDIT_METADATA, options, target);
  };
}

export interface WithAuditDeps {
  repository: IAuditLogRepository;
  idGenerator: IIdGenerator<string>;
  logger: ILogger;
  onSuccessEvent?: (entry: AuditLogEntry) => void;
}

/**
 * Envuelve la ejecución de un handler con persistencia en `audit_logs`.
 * Si el INSERT falla y `strict !== true`, emite un log ERROR estructurado en stdout
 * (`event: 'AUDIT_PERSISTENCE_FAILED'`) sin tumbar la operación de negocio.
 */
export function withAudit<THandler extends { execute: (...args: unknown[]) => Promise<unknown> }>(
  handlerInstance: THandler,
  options: AuditOptions,
  deps: WithAuditDeps,
): THandler {
  const originalExecute = handlerInstance.execute.bind(handlerInstance);

  handlerInstance.execute = async (...args: unknown[]): Promise<unknown> => {
    const command = args[0];
    const result = await originalExecute(...args);

    const requestCtx = RequestContext.get();
    const actor = requestCtx?.actor;

    const isLeft = Either.isEither(result) && result.isLeft();
    const leftVal = isLeft ? result.getLeft() : undefined;
    const errorCode = leftVal instanceof ErrorData ? leftVal.code : null;

    const resourceId = options.resourceIdFrom ? (options.resourceIdFrom(command) ?? null) : null;
    const warehouseId =
      (options.warehouseIdFrom ? options.warehouseIdFrom(command) : undefined) ??
      actor?.warehouseId ??
      null;

    const entry: AuditLogEntry = {
      id: deps.idGenerator.generateId(),
      occurredAt: new Date(),
      warehouseId,
      actorType: actor?.kind === 'USER' ? 'USER' : 'SYSTEM',
      actorId: actor?.id ?? null,
      actorRole: actor?.role ?? null,
      action: options.action,
      resourceType: options.resourceType,
      resourceId,
      outcome: isLeft ? 'FAILURE' : 'SUCCESS',
      errorCode,
      correlationId: requestCtx?.requestId ?? null,
      payload: sanitizeAuditPayload(command),
    };

    const persisted = await deps.repository.record(entry);
    if (persisted.isLeft()) {
      const persistError = persisted.getLeft();
      deps.logger.error('Failed to persist ISO 9001 audit log', persistError, {
        event: 'AUDIT_PERSISTENCE_FAILED',
        auditEntry: entry,
      });

      if (options.strict) {
        return Either.left(
          new ErrorData(
            'AUDIT_PERSISTENCE_FAILED',
            'No fue posible registrar la trazabilidad de auditoría requerida.',
            ErrorLayer.INFRASTRUCTURE,
            {
              adapterName: 'AuditAspect',
              portName: 'IAuditLogRepository',
              operation: options.action,
              module: 'core',
            },
            persistError.innerError,
          ),
        );
      }
    }

    if (!isLeft && deps.onSuccessEvent) {
      deps.onSuccessEvent(entry);
    }

    return result;
  };

  return handlerInstance;
}
