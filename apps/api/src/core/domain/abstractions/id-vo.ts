/**
 * Clase base para todos los Identity Value Objects (UUID v7)
 *
 * Provee validación del formato UUID v7 via regex
 * Las subclases usan `IdVO.check()` en su factory estático `create()`
 *
 * @example
 * ```typescript
 * export class ItemId extends IdVO {
 *   private constructor(id: string) { super(id); }
 *
 *   static create(value: string): Either<ErrorData, ItemId> {
 *     return IdVO.check(value, 'ItemId').map(id => new ItemId(id));
 *   }
 * }
 * ```
 */

import { Either } from 'src/core/types';
import type { ErrorData } from 'src/core/errors';
import { ValueObject } from './value-object';
import { DomainErrorFactory } from 'src/core/errors/factories/domain-error.factory';
import { createDomainContext } from 'src/core/errors/helpers/create-domain-context';

const UUID_V7_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export abstract class IdVO extends ValueObject<{ value: string }> {
  protected constructor(id: string) {
    super({ value: id });
  }

  /**
   * Valida que `id` sea un UUID v7 con formato correcto
   * Retorna Either<ErrorData, string> para uso con ROP
   */
  protected static check(id: string, name: string): Either<ErrorData, string> {
    const context = createDomainContext(name, 'validateFormat', {
      domainObjectKind: 'ValueObject',
    });

    if (!id || !UUID_V7_REGEX.test(id)) {
      return Either.left(
        DomainErrorFactory.validation(
          context,
          { id: ['INVALID_FORMAT'] },
          `The format for ${name} is invalid.`,
        ),
      );
    }
    return Either.right(id);
  }

  public get value(): string {
    return this.properties.value;
  }
}
