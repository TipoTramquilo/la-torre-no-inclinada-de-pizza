/**
 * Clase base para todas las Entities del dominio
 *
 * Las Entities son objetos definidos por su identidad (ID) en vez de sus atributos
 * Dos entities son iguales si comparten el mismo ID, independientemente de sus atributos
 *
 * @example
 * ```typescript
 * interface UserProps {
 *   readonly name: string;
 *   readonly isActive: boolean;
 * }
 *
 * class User extends Entity<UserProps, UserId> {
 *   private constructor(props: UserProps, id: UserId) {
 *     super(props, id);
 *   }
 *
 *   // El id (UUID v7) lo genera application (puerto `IIdGenerator`); el dominio
 *   // solo lo valida al construir el IdVO
 *   static create(id: string, name: string): Either<ErrorData, User> {
 *     return UserId.create(id)
 *       .map(id => new User({ name, isActive: true }, id));
 *   }
 *
 *   get name(): string { return this.properties.name; }
 * }
 * ```
 */

import { IdVO } from './id-vo';

export abstract class Entity<TProps, TId extends IdVO> {
  public readonly id: TId;
  protected properties: TProps;

  protected constructor(properties: TProps, id: TId) {
    this.id = id;
    this.properties = properties;
  }

  /**
   * Dos entities son iguales si son del mismo tipo y comparten el mismo ID
   */
  public equals(entity?: Entity<TProps, TId>): boolean {
    if (entity === undefined) return false;
    if (entity.constructor !== this.constructor) return false;
    return this.id.equals(entity.id);
  }
}
