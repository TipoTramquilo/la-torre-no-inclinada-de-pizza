import { getExecutionContext } from '../context/execution-context';
import { RequestContext } from '../context/request-context';
import { ErrorLayer, isErrorData } from '../../errors';
import { ErrorLogSanitizer } from './error-log-sanitizer';
import { formatTimestamp } from './format-timestamp';

/** Nivel estructurado que viaja en JSON Lines */
export type LogLevel = 'INFO' | 'WARN' | 'ERROR' | 'DEBUG';

/** Etiqueta visible en texto plano (LOG en vez de INFO) */
const PLAIN_LABEL: Record<LogLevel, string> = {
  INFO: 'LOG',
  WARN: 'WARN',
  ERROR: 'ERROR',
  DEBUG: 'DEBUG',
};

const ANSI = {
  reset: '\u001b[0m',
  cyan: '\u001b[36m',
  green: '\u001b[32m',
  yellow: '\u001b[33m',
  red: '\u001b[31m',
  magenta: '\u001b[35m',
  gray: '\u001b[90m',
} as const;

const LEVEL_COLOR: Record<LogLevel, string> = {
  INFO: ANSI.green,
  WARN: ANSI.yellow,
  ERROR: ANSI.red,
  DEBUG: ANSI.magenta,
};

/**
 * Campos que pertenecen al registro y no pueden ser sobrescritos por `meta`.
 * `error` se acepta como estructura, pero solo se serializa por el camino dedicado.
 */
const RESERVED_FIELDS = new Set([
  'timestamp',
  'level',
  'message',
  'context',
  'environment',
  'version',
  'deployment',
  'requestId',
  'actor',
  'error',
]);

export interface LogRecordInput {
  level: LogLevel;
  message: string;
  context?: string;
  meta?: Record<string, unknown>;
  error?: unknown;
  /** Solo los logs de aplicación incluyen `actor` (ver docs de observabilidad) */
  includeActor?: boolean;
}

/**
 * Normaliza cualquier error a un objeto serializable. `ErrorData` pasa por el
 * sanitizador; los stacks solo se adjuntan cuando la capa es infraestructura.
 */
export function serializeError(error: unknown): Record<string, unknown> | undefined {
  if (error === undefined || error === null) return undefined;

  if (isErrorData(error)) {
    const sanitized = ErrorLogSanitizer.sanitize(error);
    const stackTrace =
      error.layer === ErrorLayer.INFRASTRUCTURE && error.stackTrace ? error.stackTrace : undefined;
    return { ...sanitized, ...(stackTrace ? { stackTrace } : {}) };
  }

  if (error instanceof Error) {
    return { name: error.name, message: error.message };
  }

  if (isPlainObject(error)) return error;

  return { message: String(error) };
}

/** Texto corto para la línea plana; el detalle estructurado va en JSON */
function describeError(error: unknown): string | undefined {
  if (isErrorData(error)) return `${error.code}: ${error.message}`;
  if (error instanceof Error) return error.message;
  return undefined;
}

/** El error puede llegar como argumento o dentro de `meta.error` (warn/error sin stack) */
function resolveError(input: LogRecordInput): unknown {
  return input.error ?? input.meta?.error;
}

/**
 * Construye el registro canónico. Todos los escritores comparten estos campos;
 * la diferencia entre un log y otro son los campos opcionales que apliquen.
 */
export function buildLogRecord(input: LogRecordInput): Record<string, unknown> {
  const requestCtx = RequestContext.get();
  const execCtx = getExecutionContext();

  const record: Record<string, unknown> = {
    timestamp: new Date().toISOString(),
    level: input.level,
    message: input.message,
  };

  if (input.context) record.context = input.context;

  record.environment = execCtx.environment;
  record.version = execCtx.version;
  record.deployment = execCtx.deploymentId;

  if (requestCtx?.requestId) record.requestId = requestCtx.requestId;
  if (input.includeActor && requestCtx?.actor) record.actor = requestCtx.actor;

  if (input.meta) {
    for (const [key, value] of Object.entries(input.meta)) {
      if (RESERVED_FIELDS.has(key)) continue;
      record[key] = value;
    }
  }

  const error = serializeError(resolveError(input));
  if (error) record.error = error;

  return record;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Línea legible fuera de producción. Mismo encabezado para todos los escritores:
 * `[APP] <pid>  - <fecha>     <nivel> [<contexto>] <mensaje>`
 */
export function formatPlainLine(input: LogRecordInput): string {
  const level = PLAIN_LABEL[input.level];
  const color = LEVEL_COLOR[input.level];
  const context = input.context ? ` [${input.context}]` : '';

  // Un mensaje multilínea (bloque de error) ya trae su propio detalle
  const isMultiline = input.message.includes('\n');

  const details: string[] = [];
  const errorText = isMultiline ? undefined : describeError(resolveError(input));
  if (errorText) details.push(errorText);
  if (input.meta && !isMultiline) {
    const meta = Object.fromEntries(
      Object.entries(input.meta).filter(([key, value]) => {
        if (!RESERVED_FIELDS.has(key)) return true;
        // Los errores estructurados se describen arriba; los objetos ya
        // sanitizados se muestran tal cual para no perder code/layer/errorId
        return key === 'error' && !(value instanceof Error);
      }),
    );
    if (Object.keys(meta).length > 0) details.push(JSON.stringify(meta));
  }

  const tail = details.length > 0 ? ` ${details.join(' ')}` : '';

  return (
    `${ANSI.cyan}[APP]${ANSI.reset} ` +
    `${ANSI.green}${process.pid}${ANSI.reset}` +
    `${ANSI.green}  -${ANSI.reset} ` +
    `${ANSI.gray}${formatTimestamp()}${ANSI.reset}     ` +
    `${color}${level}${ANSI.reset}` +
    `${context} ${input.message}${tail}`
  );
}
