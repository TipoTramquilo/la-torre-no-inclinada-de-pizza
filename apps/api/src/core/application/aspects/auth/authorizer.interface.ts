import type { Either } from '../../../types';
import type { ErrorData } from '../../../errors';

/**
 * Actor autenticado en el contexto de la petición.
 * Obtenido de RequestContext después de pasar por un guard.
 */
export interface Actor {
  kind: string;
  id: string;
}

/**
 * Puerto de autorización: verifica si un actor puede ejecutar una operación.
 *
 * Patrón de estrategia: cada caso de uso define su autorizador concreto que
 * implementa esta interfaz. La estrategia resuelve sus propias dependencias
 * (DAO, repositorios) vía inyección en su constructor.
 *
 * Parámetros:
 *   - TInput: el comando/query con los parámetros de la operación
 *   - TResource: lo que la estrategia retorna, si es necesario. Por defecto void.
 *
 * Ejemplo:
 *   @Injectable()
 *   class ItemOwnerAuthorizer implements IAuthorizer<ItemOwnerInput> {
 *     constructor(private readonly itemRepository: IItemRepository) {}
 *
 *     async authorize(input, actor) {
 *       const access = await this.itemRepository.findOwnerId(input.itemId, actor.id);
 *       return access ? Either.right() : Either.left(notFoundError);
 *     }
 *   }
 */
export interface IAuthorizer<TInput, TResource = void> {
  authorize(input: TInput, actor?: Actor): Promise<Either<ErrorData, TResource>>;
}
