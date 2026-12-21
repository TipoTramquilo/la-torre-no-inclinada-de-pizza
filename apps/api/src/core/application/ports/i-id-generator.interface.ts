/**
 * Puerto para generación de IDs
 *
 * Cada bounded context inyecta su propia implementación
 * (e.g. UuidV7Generator para UUID v7)
 */
export interface IIdGenerator<T> {
  generateId(): T;
}
