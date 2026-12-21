import { AsyncLocalStorage } from 'node:async_hooks';
import { performance } from 'node:perf_hooks';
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
  dbSumMs?: number;
  dbWallMs?: number;
  dbQueries?: number;
  dbInFlight?: number;
  dbWallStart?: number;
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

  static startDbQuery(): void {
    const store = this.storage.getStore();
    if (!store) return;
    const inFlight = store.dbInFlight ?? 0;
    if (inFlight === 0) {
      store.dbWallStart = performance.now();
    }
    store.dbInFlight = inFlight + 1;
  }

  static endDbQuery(durationMs: number): void {
    const store = this.storage.getStore();
    if (!store) return;
    store.dbSumMs = (store.dbSumMs ?? 0) + durationMs;
    store.dbQueries = (store.dbQueries ?? 0) + 1;
    const remaining = Math.max(0, (store.dbInFlight ?? 1) - 1);
    store.dbInFlight = remaining;
    if (remaining === 0 && store.dbWallStart !== undefined) {
      store.dbWallMs = (store.dbWallMs ?? 0) + (performance.now() - store.dbWallStart);
      store.dbWallStart = undefined;
    }
  }

  static getDbTiming(): { dbSumMs: number; dbWallMs: number; dbQueries: number } {
    const store = this.storage.getStore();
    if (!store) return { dbSumMs: 0, dbWallMs: 0, dbQueries: 0 };
    const inFlightElapsed =
      (store.dbInFlight ?? 0) > 0 && store.dbWallStart !== undefined
        ? performance.now() - store.dbWallStart
        : 0;
    return {
      dbSumMs: store.dbSumMs ?? 0,
      dbWallMs: (store.dbWallMs ?? 0) + inFlightElapsed,
      dbQueries: store.dbQueries ?? 0,
    };
  }
}
