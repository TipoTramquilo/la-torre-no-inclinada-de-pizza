/**
 * Decorador de logging para handlers de comando y query.
 * Se aplica en la clase del handler.
 *
 * Solo marca la clase con metadata. El CqrsBootstrapService:
 * - Lee la metadata
 * - Envuelve el handler con lógica de logging automática
 * - Inyecta el logger desde la aplicación
 *
 * El handler NO necesita inyectar logger.
 *
 * Uso:
 *   @Log()
 *   @CommandHandler(MyCommand)
 *   export class MyHandler { ... }
 */
export const LOG_METADATA = Symbol('LOG_METADATA');

export function Log() {
  return (target: object) => {
    Reflect.defineMetadata(LOG_METADATA, true, target);
  };
}
