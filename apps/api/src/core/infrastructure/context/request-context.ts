import { AsyncLocalStorage } from 'node:async_hooks';
import type { UserRole } from '@almacen/contracts';

/**
 * Actor autenticado en el contexto de la petición.
 * Incluye rol y sede operativa (warehouseId) para `@Authorize`, `@Audit` y `@Log`.
 */
export interface Actor {
  kind: 'USER' | 'SYSTEM';
  id: string;
  role?: UserRole;
  warehouseId?: string;
}

/**
 * Estado de la petición HTTP: correlación y actor.
 * Se abre en el middleware global y se propaga a través de AsyncLocalStorage.
 */
export interface RequestStore {
  requestId: string;
  actor?: Actor;
}

export class RequestContext {
  private static readonly storage = new AsyncLocalStorage<RequestStore>();

  static run<T>(store: RequestStore, callback: () => Promise<T> | T): Promise<T> | T {
    return this.storage.run(store, callback);
  }

  static get(): RequestStore | undefined {
    return this.storage.getStore();
  }

  static setActor(
    kind: Actor['kind'],
    id: string,
    extra?: { role?: UserRole; warehouseId?: string },
  ): void {
    const store = this.storage.getStore();
    if (store) {
      store.actor = { kind, id, ...extra };
    }
  }
}
