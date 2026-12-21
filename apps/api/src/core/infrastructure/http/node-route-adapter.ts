import { NodeAdapter } from '@nestjs/platform-node';

/** Ruta tal como Nest la registro en el adapter, con prefijo global incluido */
export interface RegisteredRoute {
  readonly path: string;
  readonly method: string;
}

/**
 * `NodeAdapter` que recuerda las rutas registradas
 *
 * Nest registra cada ruta sobre el adapter (`adapter.get(path, handler)`, ...), asi
 * que interceptar esos metodos entrega el path ya normalizado y con prefijo global,
 * sin leer internals del router. `NodeRouter` no expone su tabla de rutas y
 * `setOnRouteTriggered` se dispara en cada peticion, no en el registro
 *
 * Lo necesita el fallback de `405`: sin la lista de rutas no se puede distinguir
 * "path inexistente" de "path existe con otro metodo"
 */
export class NodeRouteAdapter extends NodeAdapter {
  private readonly registered: RegisteredRoute[] = [];

  public getRegisteredRoutes(): readonly RegisteredRoute[] {
    return this.registered;
  }

  public override get(...args: unknown[]): unknown {
    return this.track('get', 'GET', args);
  }

  public override post(...args: unknown[]): unknown {
    return this.track('post', 'POST', args);
  }

  public override put(...args: unknown[]): unknown {
    return this.track('put', 'PUT', args);
  }

  public override patch(...args: unknown[]): unknown {
    return this.track('patch', 'PATCH', args);
  }

  public override delete(...args: unknown[]): unknown {
    return this.track('delete', 'DELETE', args);
  }

  public override head(...args: unknown[]): unknown {
    return this.track('head', 'HEAD', args);
  }

  public override options(...args: unknown[]): unknown {
    return this.track('options', 'OPTIONS', args);
  }

  public override search(...args: unknown[]): unknown {
    return this.track('search', 'SEARCH', args);
  }

  public override all(...args: unknown[]): unknown {
    return this.track('all', 'ALL', args);
  }

  public override propfind(...args: unknown[]): unknown {
    return this.track('propfind', 'PROPFIND', args);
  }

  public override proppatch(...args: unknown[]): unknown {
    return this.track('proppatch', 'PROPPATCH', args);
  }

  public override mkcol(...args: unknown[]): unknown {
    return this.track('mkcol', 'MKCOL', args);
  }

  public override copy(...args: unknown[]): unknown {
    return this.track('copy', 'COPY', args);
  }

  public override move(...args: unknown[]): unknown {
    return this.track('move', 'MOVE', args);
  }

  public override lock(...args: unknown[]): unknown {
    return this.track('lock', 'LOCK', args);
  }

  public override unlock(...args: unknown[]): unknown {
    return this.track('unlock', 'UNLOCK', args);
  }

  /** Registra el path y delega en la implementacion base del adapter */
  private track(verb: keyof NodeAdapter, method: string, args: unknown[]): unknown {
    const [path] = args;
    if (typeof path === 'string') {
      this.registered.push({ path, method });
    }

    const base = NodeAdapter.prototype[verb] as (...baseArgs: unknown[]) => unknown;

    return base.apply(this, args);
  }
}
