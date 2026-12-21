/**
 * Inspired by quizzy-backend project
 * https://github.com/Franku03/quizzy-backend
 *
 * Either<TLeft, TRight> — Mónada para implementar ROP en TypeScript
 *
 * Una mónada discriminated union que representa uno de dos posibles valores:
 * - Left (fallo, error)
 * - Right (éxito, valor correcto)
 *
 * Convención: Left contiene errores, Right contiene resultados exitosos
 *
 * @example
 * ```typescript
 * const result = Either.right<string, number>(42);
 * const mapped = result.map(v => v * 2); // Either.right(84)
 * const chained = result.chain(v => v > 0 ? Either.right(v) : Either.left('negative'));
 * ```
 */
export class Either<TLeft, TRight> {
  private readonly value: TLeft | TRight;
  private readonly isLeftValue: boolean;

  private constructor(value: TLeft | TRight, isLeft: boolean) {
    this.value = value;
    this.isLeftValue = isLeft;
  }

  // --- Factories ---

  /** Crea una instancia representando un fallo (lado izquierdo del railway) */
  public static left<L, R>(value: L): Either<L, R> {
    return new Either<L, R>(value, true);
  }

  /** Crea una instancia representando un éxito (lado derecho del railway) */
  public static right<L, R>(value: R): Either<L, R> {
    return new Either<L, R>(value, false);
  }

  // --- State ---

  /** Retorna true si el objeto contiene un valor de tipo TLeft */
  public isLeft(): boolean {
    return this.isLeftValue;
  }

  /** Retorna true si el objeto contiene un valor de tipo TRight */
  public isRight(): boolean {
    return !this.isLeftValue;
  }

  /** Extrae el valor Left. Lanza error si se intenta acceder a un valor inexistente */
  public getLeft(): TLeft {
    if (!this.isLeftValue) {
      throw new Error('Cannot get Left from a Right Either');
    }
    return this.value as TLeft;
  }

  /** Extrae el valor Right. Lanza error si se intenta acceder a un valor inexistente */
  public getRight(): TRight {
    if (this.isLeftValue) {
      throw new Error('Cannot get Right from a Left Either');
    }
    return this.value as TRight;
  }

  // --- Sync Transforms ---

  /** Transforma el valor Right mediante una función (functor map); mantiene el Left si existe */
  public map<R>(fn: (value: TRight) => R): Either<TLeft, R> {
    if (this.isLeftValue) {
      return Either.left(this.value as TLeft);
    }
    return Either.right(fn(this.value as TRight));
  }

  /** Transforma el valor Left mediante una función; mantiene el Right si existe */
  public mapLeft<L>(fn: (error: TLeft) => L): Either<L, TRight> {
    if (!this.isLeftValue) {
      return Either.right(this.value as TRight);
    }
    return Either.left(fn(this.value as TLeft));
  }

  /** Encadena otra operación que devuelve un Either (bind/flatMap); ideal para validaciones secuenciales en el railway */
  public chain<R>(fn: (value: TRight) => Either<TLeft, R>): Either<TLeft, R> {
    if (this.isLeftValue) {
      return Either.left(this.value as TLeft);
    }
    return fn(this.value as TRight);
  }

  // --- Async Transforms ---

  /** Encadena una operación asíncrona que devuelve un Promise<Either> (async bind) */
  public async chainAsync<R>(
    fn: (value: TRight) => Promise<Either<TLeft, R>>,
  ): Promise<Either<TLeft, R>> {
    if (this.isLeftValue) {
      return Either.left(this.value as TLeft);
    }
    return fn(this.value as TRight);
  }

  /** Transforma el valor Right mediante una función asíncrona (functor map async) */
  public async mapAsync<R>(fn: (value: TRight) => Promise<R>): Promise<Either<TLeft, R>> {
    if (this.isLeftValue) {
      return Either.left<TLeft, R>(this.value as TLeft);
    }
    return Either.right<TLeft, R>(await fn(this.value as TRight));
  }

  /** Ejecuta un efecto asíncrono sobre el Right y conserva el valor original */
  public async tapChainAsync(
    fn: (value: TRight) => Promise<Either<TLeft, unknown>>,
  ): Promise<Either<TLeft, TRight>> {
    if (this.isLeftValue) {
      return Either.left<TLeft, TRight>(this.value as TLeft);
    }

    const result = await fn(this.value as TRight);
    if (result.isLeft()) {
      return Either.left<TLeft, TRight>(result.getLeft());
    }

    return Either.right<TLeft, TRight>(this.value as TRight);
  }

  // --- Pipeline ---

  /**
   * Encadena pasos en serie sobre el valor Right, cortando en el primer Left
   * Cada paso recibe la salida del anterior y devuelve un Either (sync o async)
   * El resultado es tipado end-to-end (sin `any`, sin casts en los call sites)
   */
  public pipe(): Promise<Either<TLeft, TRight>>;
  public pipe<T1>(step1: EitherStep<TLeft, TRight, T1>): Promise<Either<TLeft, T1>>;
  public pipe<T1, T2>(
    step1: EitherStep<TLeft, TRight, T1>,
    step2: EitherStep<TLeft, T1, T2>,
  ): Promise<Either<TLeft, T2>>;
  public pipe<T1, T2, T3>(
    step1: EitherStep<TLeft, TRight, T1>,
    step2: EitherStep<TLeft, T1, T2>,
    step3: EitherStep<TLeft, T2, T3>,
  ): Promise<Either<TLeft, T3>>;
  public pipe<T1, T2, T3, T4>(
    step1: EitherStep<TLeft, TRight, T1>,
    step2: EitherStep<TLeft, T1, T2>,
    step3: EitherStep<TLeft, T2, T3>,
    step4: EitherStep<TLeft, T3, T4>,
  ): Promise<Either<TLeft, T4>>;
  public pipe<T1, T2, T3, T4, T5>(
    step1: EitherStep<TLeft, TRight, T1>,
    step2: EitherStep<TLeft, T1, T2>,
    step3: EitherStep<TLeft, T2, T3>,
    step4: EitherStep<TLeft, T3, T4>,
    step5: EitherStep<TLeft, T4, T5>,
  ): Promise<Either<TLeft, T5>>;
  public pipe<T1, T2, T3, T4, T5, T6>(
    step1: EitherStep<TLeft, TRight, T1>,
    step2: EitherStep<TLeft, T1, T2>,
    step3: EitherStep<TLeft, T2, T3>,
    step4: EitherStep<TLeft, T3, T4>,
    step5: EitherStep<TLeft, T4, T5>,
    step6: EitherStep<TLeft, T5, T6>,
  ): Promise<Either<TLeft, T6>>;
  public pipe<T1, T2, T3, T4, T5, T6, T7>(
    step1: EitherStep<TLeft, TRight, T1>,
    step2: EitherStep<TLeft, T1, T2>,
    step3: EitherStep<TLeft, T2, T3>,
    step4: EitherStep<TLeft, T3, T4>,
    step5: EitherStep<TLeft, T4, T5>,
    step6: EitherStep<TLeft, T5, T6>,
    step7: EitherStep<TLeft, T6, T7>,
  ): Promise<Either<TLeft, T7>>;
  public pipe<T1, T2, T3, T4, T5, T6, T7, T8>(
    step1: EitherStep<TLeft, TRight, T1>,
    step2: EitherStep<TLeft, T1, T2>,
    step3: EitherStep<TLeft, T2, T3>,
    step4: EitherStep<TLeft, T3, T4>,
    step5: EitherStep<TLeft, T4, T5>,
    step6: EitherStep<TLeft, T5, T6>,
    step7: EitherStep<TLeft, T6, T7>,
    step8: EitherStep<TLeft, T7, T8>,
  ): Promise<Either<TLeft, T8>>;
  public async pipe(
    ...steps: ReadonlyArray<EitherStep<TLeft, never, unknown>>
  ): Promise<Either<TLeft, unknown>> {
    let current = this as unknown as Either<TLeft, unknown>;

    for (const step of steps) {
      if (current.isLeft()) break;

      // La firma publica garantiza el encadenado; aca se borra el tipado
      // del paso para poder ejecutarlo en el loop (ver sobrecargas)
      const run = step as (
        value: unknown,
      ) => Either<TLeft, unknown> | Promise<Either<TLeft, unknown>>;
      // Secuencial por diseno: cada paso depende del resultado anterior
      // oxlint-disable-next-line no-await-in-loop
      current = await run(current.getRight());
    }

    return current;
  }

  // --- Side Effects ---

  /** Ejecuta un side effect sobre el Right y retorna el Either original */
  public tap(fn: (value: TRight) => void): this {
    if (!this.isLeftValue) {
      fn(this.value as TRight);
    }
    return this;
  }

  // --- Fold ---

  /**
   * Consume ambos lados del railway
   * Retorna el resultado de la función correspondiente al lado activo
   */
  public fold<L, R>(onLeft: (error: TLeft) => L, onRight: (value: TRight) => R): L | R {
    if (this.isLeftValue) {
      return onLeft(this.value as TLeft);
    }
    return onRight(this.value as TRight);
  }

  // --- Utilities ---

  /** Envuelve una función síncrona en un Either, capturando excepciones como Left */
  public static tryCatch<L, R>(fn: () => R, onError: (error: unknown) => L): Either<L, R> {
    try {
      return Either.right(fn());
    } catch (error) {
      return Either.left(onError(error));
    }
  }

  /** Envuelve una función asíncrona en un Either, capturando excepciones como Left */
  public static async tryCatchAsync<L, R>(
    fn: () => Promise<R>,
    onError: (error: unknown) => L,
  ): Promise<Either<L, R>> {
    try {
      return Either.right(await fn());
    } catch (error) {
      return Either.left(onError(error));
    }
  }

  /**
   * Combina varios Either en uno solo: corta en el primer Left y devuelve la
   * tupla de derechos en el mismo orden de entrada
   */
  public static all<TEithers extends readonly unknown[]>(
    values: readonly [...TEithers],
  ): Either<EitherLeft<TEithers[number]>, EitherRights<TEithers>> {
    const rights: unknown[] = [];

    for (const item of values as readonly Either<unknown, unknown>[]) {
      if (item.isLeft()) {
        return Either.left(item.getLeft() as EitherLeft<TEithers[number]>);
      }

      rights.push(item.getRight());
    }

    return Either.right(rights as unknown as EitherRights<TEithers>);
  }

  /** Type Guard para verificar si un objeto es una instancia de Either */
  public static isEither<L, R>(obj: unknown): obj is Either<L, R> {
    return obj instanceof Either;
  }
}

/**
 * Paso de pipeline: recibe la salida del paso anterior y devuelve un Either
 * Puede ser sincrono o asincrono
 */
export type EitherStep<TLeft, TIn, TOut> = (
  value: TIn,
) => Either<TLeft, TOut> | Promise<Either<TLeft, TOut>>;

/** Left comun de una tupla de `Either` (para `Either.all`) */
type EitherLeft<T> = T extends Either<infer TLeft, unknown> ? TLeft : never;

/** Tupla de derechos de una tupla de `Either` (para `Either.all`) */
type EitherRights<T extends readonly unknown[]> = {
  readonly [K in keyof T]: T[K] extends Either<unknown, infer TRight> ? TRight : never;
};
