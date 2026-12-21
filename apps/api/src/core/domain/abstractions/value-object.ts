/**
 * Clase base para todos los Value Objects del dominio
 *
 * Los Value Objects son objetos inmutables sin identidad, definidos por sus atributos
 * Dos Value Objects son iguales si tienen los mismos atributos (igualdad profunda)
 *
 * @example
 * ```typescript
 * interface MoneyProps {
 *   readonly amount: number;
 *   readonly currency: string;
 * }
 *
 * class Money extends ValueObject<MoneyProps> {
 *   private constructor(amount: number, currency: string) {
 *     super({ amount, currency });
 *   }
 *
 *   static create(amount: number, currency: string): Either<ErrorData, Money> {
 *     if (amount < 0) return Either.left(/* error *\/);
 *     return Either.right(new Money(amount, currency));
 *   }
 *
 *   get amount(): number { return this.properties.amount; }
 *   get currency(): string { return this.properties.currency; }
 * }
 * ```
 */

export abstract class ValueObject<T extends object> {
  protected constructor(protected readonly properties: T) {
    Object.freeze(this.properties);
  }

  /**
   * Dos Value Objects son iguales si son del mismo tipo
   * y sus propiedades son profundamente iguales
   */
  public equals(vo?: ValueObject<T>): boolean {
    if (vo === undefined) return false;
    if (
      !(vo instanceof this.constructor) &&
      !(this instanceof (vo.constructor as new (...args: never[]) => unknown))
    ) {
      return false;
    }
    return ValueObject.deepEqual(this.properties, vo.properties);
  }

  /**
   * Retorna una copia readonly de las propiedades
   */
  public getProperties(): Readonly<T> {
    return this.properties;
  }

  /**
   * Comparación de igualdad profunda entre dos valores
   *
   * arrays, ValueObjects, objetos con .equals(), y objetos planos
   * Soporta referencias circulares via WeakMap
   */
  protected static deepEqual(
    a: unknown,
    b: unknown,
    visited = new WeakMap<object, unknown>(),
  ): boolean {
    if (a === b) return true;

    if (a === null || a === undefined || b === null || b === undefined) {
      return false;
    }

    if (typeof a !== 'object' || typeof b !== 'object') {
      return false;
    }

    const objA = a as Record<string, unknown>;
    const objB = b as Record<string, unknown>;

    if (objA.constructor !== objB.constructor) return false;

    if (visited.has(objA)) return visited.get(objA) === objB;
    visited.set(objA, objB);

    if (a instanceof ValueObject && b instanceof ValueObject) {
      return ValueObject.deepEqual(a.getProperties(), b.getProperties(), visited);
    }

    if (a instanceof Date && b instanceof Date) {
      return a.getTime() === b.getTime();
    }

    if (a instanceof RegExp && b instanceof RegExp) {
      return a.toString() === b.toString();
    }

    if (a instanceof Map && b instanceof Map) {
      if (a.size !== b.size) return false;
      for (const [key, val] of a) {
        if (!b.has(key)) return false;
        if (!ValueObject.deepEqual(val, b.get(key), visited)) return false;
      }
      return true;
    }

    if (a instanceof Set && b instanceof Set) {
      if (a.size !== b.size) return false;
      for (const item of a) {
        if (!b.has(item)) return false;
      }
      return true;
    }

    if (
      typeof (a as { equals?: unknown }).equals === 'function' &&
      typeof (b as { equals?: unknown }).equals === 'function'
    ) {
      return (a as { equals: (other: unknown) => boolean }).equals(b);
    }

    if (Array.isArray(a) && Array.isArray(b)) {
      if (a.length !== b.length) return false;
      for (let i = 0; i < a.length; i++) {
        if (!ValueObject.deepEqual(a[i], b[i], visited)) return false;
      }
      return true;
    }

    const keysA = Object.keys(objA);
    const keysB = Object.keys(objB);

    if (keysA.length !== keysB.length) return false;

    for (const key of keysA) {
      if (!Object.prototype.hasOwnProperty.call(objB, key)) return false;
      if (!ValueObject.deepEqual(objA[key], objB[key], visited)) return false;
    }

    return true;
  }
}
