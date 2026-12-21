/**
 * Puerto de logging de la capa de aplicación.
 * La implementación concreta (infraestructura) enriquece los mensajes
 * con contexto de petición (requestId, actor) automáticamente.
 *
 * No asume ningún nivel de severidad: el adaptador decide cómo mapear
 * `warn` vs `error` según el contexto (Left de dominio ---> warn; infraestructura ---> error).
 */
export interface ILogger {
  /**
   * Loguea un evento informativo (éxito, inicio, etc.)
   */
  log(message: string, meta?: Record<string, unknown>): void;

  /**
   * Loguea un aviso (error controlado: validación, recurso no encontrado, etc.)
   */
  warn(message: string, meta?: Record<string, unknown>): void;

  /**
   * Loguea un error (excepción no controlada, falla de infraestructura, etc.)
   */
  error(message: string, error?: unknown, meta?: Record<string, unknown>): void;

  /**
   * Loguea un detalle de diagnóstico (solo visible fuera de producción)
   */
  debug(message: string, meta?: Record<string, unknown>): void;

  /**
   * Devuelve el mismo logger atado a un contexto distinto.
   * Es la forma de identificar al emisor sin cambiar la firma de cada método.
   */
  child(context: string): ILogger;
}
