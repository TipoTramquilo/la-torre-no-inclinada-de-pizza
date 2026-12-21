import type { HttpServer, INestApplication } from '@nestjs/common';
import type { NodeRequest, NodeResponse } from '@nestjs/platform-node';
import type { ProblemDetailsMapper } from '../../errors/mappers/rfc-9457-problem-details.mapper';
import type { NodeRouteAdapter, RegisteredRoute } from './node-route-adapter';

type NextFunction = (error?: unknown) => void;

const GET = 'GET';
const HEAD = 'HEAD';
const OPTIONS = 'OPTIONS';

/**
 * Rutas registradas en el router y los metodos que atienden
 *
 * La clave de una ruta es un **patron** (`/:itemId`), no un path concreto: por eso
 * cada una se compila una vez y se resuelve por expresion regular, en lugar de
 * buscar por igualdad contra lo que pidio el cliente
 *
 * Las rutas salen de `NodeRouteAdapter`, que las captura cuando Nest las registra:
 * `NodeRouter` no expone su tabla y `setOnRouteTriggered` se dispara por peticion
 */
export class RouteMethodRegistry {
  private constructor(
    /** Path literal -> metodos, ya unidos con los patrones que tambien lo cubren */
    private readonly literalPaths: ReadonlyMap<string, ReadonlySet<string>>,
    /** Patrones con parametro o wildcard: solo se evaluan si el path no es literal */
    private readonly dynamicRoutes: readonly {
      readonly pattern: RegExp;
      readonly methods: ReadonlySet<string>;
    }[],
  ) {}

  public static fromRoutes(routes: readonly RegisteredRoute[]): RouteMethodRegistry {
    // Una misma ruta se registra una vez por metodo (GET y POST son dos entradas con
    // el mismo path): hay que unir sus metodos, o el segundo metodo parece no existir
    // y este middleware contesta un 405 que no corresponde
    const byPath = new Map<string, Set<string>>();

    for (const route of routes) {
      const methods = byPath.get(route.path) ?? new Set<string>();
      methods.add(route.method);
      byPath.set(route.path, methods);
    }

    const isDynamic = (path: string): boolean =>
      path.split('/').some((segment) => segment.startsWith(':') || segment.startsWith('*'));

    const literalPaths = new Map<string, ReadonlySet<string>>();
    const dynamicRoutes: { pattern: RegExp; methods: ReadonlySet<string> }[] = [];

    for (const [path, methods] of byPath) {
      if (isDynamic(path)) {
        dynamicRoutes.push({ pattern: RouteMethodRegistry.toPattern(path), methods });
        continue;
      }

      // Se precalcula la union: un patron con parametro cubre tambien los paths
      // literales de al lado (`/dashboard/news/:id` cubre `/dashboard/news/attachments`),
      // y mirar solo el literal decide mal
      const union = new Set(methods);
      for (const [otherPath, otherMethods] of byPath) {
        if (otherPath === path || !isDynamic(otherPath)) continue;
        if (!RouteMethodRegistry.toPattern(otherPath).test(path)) continue;
        for (const method of otherMethods) union.add(method);
      }

      literalPaths.set(path, union);
    }

    return new RouteMethodRegistry(literalPaths, dynamicRoutes);
  }

  /**
   * Metodos de **todas** las rutas que cubren el path, o `undefined` si ninguna lo cubre
   *
   * Los paths literales salen de un `Map` (un lookup por peticion, sin regex); los
   * patrones con parametro se evaluan solo cuando el path no es literal
   */
  public allowedMethods(path: string): ReadonlySet<string> | undefined {
    const normalized = RouteMethodRegistry.withoutTrailingSlash(path);
    const literal = this.literalPaths.get(normalized);
    if (literal) return literal;

    const methods = new Set<string>();
    for (const route of this.dynamicRoutes) {
      if (!route.pattern.test(normalized)) continue;
      for (const method of route.methods) methods.add(method);
    }

    return methods.size > 0 ? methods : undefined;
  }

  /** `/api/health/live/` y `/api/health/live` son la misma ruta para el router */
  private static withoutTrailingSlash(path: string): string {
    return path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;
  }

  /**
   * `HEAD` lo sirve el handler de `GET`, asi que no es un metodo faltante
   */
  public static allows(methods: ReadonlySet<string>, requestMethod: string): boolean {
    const method = requestMethod.toUpperCase();

    if (methods.has(method)) return true;
    return method === HEAD && methods.has(GET);
  }

  /** `Allow` ordenado; suma `HEAD` cuando `GET` esta permitido */
  public static toAllowHeader(methods: ReadonlySet<string>): string {
    const allowed = new Set(methods);
    if (allowed.has(GET)) allowed.add(HEAD);

    return [...allowed].toSorted().join(', ');
  }

  /** Patron de ruta (`:param`, `*wildcard`) a expresion regular anclada */
  private static toPattern(path: string): RegExp {
    const source = path
      .split('/')
      .map((segment) => RouteMethodRegistry.segmentToSource(segment))
      .join('/');

    return new RegExp(`^${source}/?$`);
  }

  private static segmentToSource(segment: string): string {
    if (segment.startsWith(':')) return '[^/]+';
    if (segment.startsWith('*')) return '.*';

    return segment.replaceAll(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
}

/**
 * `405` con `Allow` para un path que existe pero no con ese metodo
 *
 * Se registra **antes** de `init()` a proposito: `@nestjs/core` monta su handler de
 * no-encontrado sobre las rutas ya registradas, asi que un fallback registrado despues
 * nunca llega a ver la peticion y el 405 declarado en el contrato no existe. Este
 * middleware solo decide ese caso y delega el resto: el 404 de un path inexistente
 * sigue siendo el de siempre
 *
 * Queda detras de CORS, que ya contesta los `OPTIONS` (preflight y no preflight)
 */
export function registerMethodNotAllowed(
  app: INestApplication,
  problemDetails: ProblemDetailsMapper,
): void {
  // getHttpAdapter() devuelve AbstractHttpAdapter, que en runtime es NodeRouteAdapter
  // oxlint-disable-next-line typescript/no-unsafe-class-instance-assignment
  const adapter = app.getHttpAdapter() as HttpServer<NodeRequest, NodeResponse> & NodeRouteAdapter;
  let registry: RouteMethodRegistry | undefined;

  adapter.use((req: NodeRequest, res: NodeResponse, next: NextFunction) => {
    // CORS contesta los OPTIONS antes de llegar aca; no es un metodo faltante
    if (res.headersSent || req.method === OPTIONS) {
      next();
      return;
    }

    // Las rutas se registran durante `init()`, asi que la tabla se arma en la primera
    // peticion: antes estaria incompleta
    registry ??= RouteMethodRegistry.fromRoutes(adapter.getRegisteredRoutes());
    const path = req.path ?? '/';
    const allowed = registry.allowedMethods(path);
    if (!allowed || RouteMethodRegistry.allows(allowed, req.method ?? '')) {
      next();
      return;
    }

    res.setHeader('Allow', RouteMethodRegistry.toAllowHeader(allowed));
    const problem = problemDetails.toMethodNotAllowed(path);
    res.status(problem.status).type('application/problem+json').json(problem);
  });
}

/**
 * `404` problem+json para lo que no atiende nadie
 *
 * Va despues de `init()`: cubre los paths fuera del prefijo, donde el handler de
 * Nest no alcanza
 */
export function registerHttpFallback(
  app: INestApplication,
  problemDetails: ProblemDetailsMapper,
): void {
  const adapter = app.getHttpAdapter() as HttpServer<NodeRequest, NodeResponse>;

  adapter.use((req: NodeRequest, res: NodeResponse) => {
    if (res.headersSent) return;

    const problem = problemDetails.toNotFound(req.url ?? '/');
    res.status(problem.status).type('application/problem+json').json(problem);
  });
}
