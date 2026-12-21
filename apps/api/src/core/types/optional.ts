/**
 * Inspired by quizzy-backend project
 * https://github.com/Franku03/quizzy-backend
 *
 * Optional<T> — Mónada wrapper para valores nullable
 *
 * Una mónada que representa un valor que puede o no existir
 * Proporciona operaciones funcionales para transformar y consumir valores de forma segura
 *
 * @example
 * ```typescript
 * const opt = Optional.of('hello');
 * opt.map(v => v.toUpperCase()); // Optional.of('HELLO')
 * opt.getOrElse('default'); // 'hello'
 *
 * const empty = Optional.empty<string>();
 * empty.getOrElse('default'); // 'default'
 * ```
 */
export class Optional<T> {
  private readonly value: T | undefined;
  private readonly hasValueFlag: boolean;

  private constructor(value: T | undefined) {
    this.value = value;
    this.hasValueFlag = value !== undefined;
  }

  // --- Factories ---

  /** Crea un Optional con el valor proporcionado */
  public static of<T>(value: T): Optional<T> {
    return new Optional(value);
  }

  /** Crea un Optional vacío (sin valor) */
  public static empty<T>(): Optional<T> {
    return new Optional<T>(undefined);
  }

  // --- State ---

  /** Retorna true si el Optional contiene un valor */
  public hasValue(): boolean {
    return this.hasValueFlag;
  }

  /** Extrae el valor. Lanza error si el Optional está vacío */
  public getValue(): T {
    if (!this.hasValueFlag) {
      throw new Error('Cannot get value from an empty Optional');
    }
    return this.value as T;
  }

  // --- Sync Transforms ---

  /** Transforma el valor contenido si existe; retorna un Optional vacío si está vacío */
  public map<U>(fn: (value: T) => U): Optional<U> {
    if (!this.hasValueFlag) {
      return Optional.empty<U>();
    }
    return Optional.of(fn(this.value as T));
  }

  /** Encadena una operación que retorna un Optional; propaga el vacío si está vacío */
  public chain<U>(fn: (value: T) => Optional<U>): Optional<U> {
    if (!this.hasValueFlag) {
      return Optional.empty<U>();
    }
    return fn(this.value as T);
  }

  // --- Fold ---

  /** Retorna el valor contenido o el valor por defecto si está vacío */
  public getOrElse(defaultValue: T): T {
    return this.hasValueFlag ? (this.value as T) : defaultValue;
  }

  // --- Utilities ---

  /** Type Guard para verificar si un objeto es una instancia de Optional */
  public static isOptional(obj: unknown): obj is Optional<unknown> {
    return obj instanceof Optional;
  }
}
