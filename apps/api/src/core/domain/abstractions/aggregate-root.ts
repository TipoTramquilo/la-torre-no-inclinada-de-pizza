/**
 * Clase base para todos los Aggregate Roots del dominio
 *
 * Un Aggregate Root es el límite de consistencia de un aggregate
 * Asegura que todos los invariantes se cumplan antes de aplicar cambios de estado
 *
 * Los domain events se implementan manualmente en cada aggregate
 * que los necesite (no están forzados en la base)
 *
 * @example
 * ```typescript
 * interface OrderProps {
 *   readonly items: OrderItem[];
 *   readonly status: OrderStatus;
 * }
 *
 * class Order extends AggregateRoot<OrderProps, OrderId> {
 *   private constructor(props: OrderProps, id: OrderId) {
 *     super(props, id);
 *   }
 *
 *   // El id (UUID v7) lo genera application (puerto `IIdGenerator`); el dominio
 *   // solo lo valida al construir el IdVO
 *   static create(id: string, items: OrderItem[]): Either<ErrorData, Order> {
 *     return OrderId.create(id)
 *       .map(id => new Order({ items, status: OrderStatus.PENDING }, id));
 *   }
 *
 *   protected checkInvariants(): void {
 *     if (this.properties.items.length === 0) {
 *       throw new Error('Order must have at least one item');
 *     }
 *   }
 * }
 * ```
 */

import { Entity } from './entity';
import { IdVO } from './id-vo';

export abstract class AggregateRoot<TProps, TId extends IdVO> extends Entity<TProps, TId> {
  protected constructor(properties: TProps, id: TId) {
    super(properties, id);
  }

  /**
   * Llamado después de la construcción para verificar invariantes de dominio
   * Las subclases deben lanzar errores o retornar errores para estado inválido
   */
  protected abstract checkInvariants(): void;
}
