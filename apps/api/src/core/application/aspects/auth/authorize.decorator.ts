import type { IAuthorizer } from './authorizer.interface';
import { Either } from '../../../types';
import { RequestContext } from '../../../infrastructure/context/request-context';

/**
 * Tipo genérico para una clase que implementa IAuthorizer.
 * Se usa en el decorador para obtener la instancia vía ModuleRef en bootstrap.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AuthorizerClass = new (...args: any[]) => IAuthorizer<any, any>;

/**
 * Decorador de autorización para handlers de comando y query.
 * Se aplica en la clase del handler.
 *
 * Flujo (en bootstrap):
 *   1. Detecta el decorador @Authorize en la clase
 *   2. Resuelve la estrategia vía ModuleRef.get(Strategy)
 *   3. Envuelve el handler con withAuthorization
 *   4. Antes de ejecutar: llama strategyInstance.authorize(input, actor)
 *   5. Si Left: retorna el error
 *   6. Si Right: ejecuta el handler
 *
 * Uso:
 *   @Authorize(ItemOwnerAuthorizer)
 *   @CommandHandler(UpdateItemCommand)
 *   export class UpdateItemHandler { ... }
 *
 * @param Strategy Clase que implementa IAuthorizer (será inyectada por NestJS)
 */
export function Authorize(Strategy: AuthorizerClass): ClassDecorator {
  return function (target: object) {
    Reflect.defineMetadata('__authorize__', { Strategy }, target);
  };
}

export const AUTHORIZE_METADATA = '__authorize__';

/**
 * Envuelve un handler con lógica de autorización.
 * Se llama desde CqrsBootstrapService cuando detecta @Authorize.
 *
 * @param handlerInstance La instancia del handler
 * @param strategyInstance Instancia de la estrategia, resuelta vía ModuleRef.get() en bootstrap
 */
export function withAuthorization<TCommand, TResult>(
  handlerInstance: unknown,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  strategyInstance: IAuthorizer<any>,
): unknown {
  const handler = handlerInstance as Record<string, unknown>;
  const originalExecute = (handler.execute as (cmd: TCommand) => Promise<TResult>).bind(
    handlerInstance,
  );

  (handler as Record<string, unknown>).execute = async (input: TCommand): Promise<TResult> => {
    // El actor se obtiene del RequestContext en runtime
    const ctx = RequestContext.get();
    const actor = ctx?.actor;

    // La estrategia ya tiene sus dependencias inyectadas por NestJS
    const authResult = await strategyInstance.authorize(input, actor);

    if (Either.isEither(authResult) && authResult.isLeft()) {
      return authResult as TResult;
    }

    return originalExecute(input);
  };

  return handlerInstance;
}
