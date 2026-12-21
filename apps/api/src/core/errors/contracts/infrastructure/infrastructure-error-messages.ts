/**
 * Mensajes de error centralizados para la capa de infraestructura.
 * Se usan en DAOs, adaptadores, pipes, y mappers de error.
 */

export const INFRASTRUCTURE_ERROR_MESSAGES = {
  // ================ HTTP REQUEST ================
  VALIDATION_ERROR_BODY: 'La solicitud contiene errores de validación en los campos proporcionados',
  INVALID_QUERY_PARAMS: 'Uno o más parámetros de consulta son inválidos o faltantes',
  MALFORMED_JSON: 'El cuerpo de la solicitud contiene un JSON inválido o no parseable.',
  INVALID_IDEMPOTENCY_KEY: 'La cabecera Idempotency-Key es obligatoria y debe ser un UUID v7 válido.',
  IDEMPOTENCY_REQUEST_IN_PROGRESS:
    'Ya existe una solicitud en progreso con esta Idempotency-Key. Intenta nuevamente en unos segundos.',
  SECURITY_ADAPTER_ERROR: 'No se pudo completar la operación criptográfica de seguridad.',
  EXCHANGE_RATE_UNAVAILABLE: 'No se pudo obtener la tasa oficial del BCV.',

  // ================ STORAGE ================
  STORAGE_READ_FAILED: 'Failed to read from storage',
  STORAGE_WRITE_FAILED: 'Failed to write to storage',

  // ================ BOOTSTRAP ================
  BOOTSTRAP_FAILED: 'Bootstrap failed',

  // ================ DATABASE ================
  DB_CONNECTION_ERROR: 'Could not connect to the database.',
  DB_READONLY: 'Cannot write to a read-only database instance.',
  DB_TIMEOUT: 'Database query was canceled (timeout).',
  DB_CONCURRENCY_CONFLICT: 'Concurrent transaction conflict; retry the operation.',
  DB_SCHEMA_VALIDATION: 'Table or view does not exist in the database schema.',
  DB_SHUTTING_DOWN: 'Database is shutting down.',
  UNKNOWN_DATABASE_ERROR: 'Unknown database infrastructure error.',

  // ================ FOREIGN KEYS ================
  FOREIGN_KEY_VIOLATION: 'Referenced parent resource does not exist.',
  RESOURCE_STILL_REFERENCED: 'Resource is still referenced by child records.',

  // ================ GENERIC ================
  CONSTRAINT_VIOLATION: 'Violación de restricción de base de datos.',
  RESOURCE_EXISTS: 'El recurso ya existe.',
  RESOURCE_NOT_FOUND_REF: 'Referenced resource does not exist or is still in use.',
  MISSING_REQUIRED_FIELD: 'Falta un campo obligatorio.',
  INVALID_VALUES: 'Alguno de los valores enviados no es valido.',
  DATABASE_ERROR: 'Error en la base de datos.',
} as const;

export type InfrastructureErrorKey = keyof typeof INFRASTRUCTURE_ERROR_MESSAGES;
