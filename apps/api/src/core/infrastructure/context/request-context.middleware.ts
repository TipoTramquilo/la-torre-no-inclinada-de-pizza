import { Injectable, NestMiddleware } from '@nestjs/common';
import type { Request, Response, NextFunction } from 'express';
import { randomUUID } from 'node:crypto';
import { RequestContext } from './request-context';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REQUEST_ID_HEADER = 'x-request-id';
const REQUEST_ID_RESPONSE_HEADER = 'X-Request-Id';

/**
 * Middleware global que abre el contexto de petición.
 * - Valida el requestId del cliente, o genera uno nuevo
 * - Abre el AsyncLocalStorage con el requestId
 * - Devuelve el requestId en la respuesta para trazabilidad
 *
 * Se registra al principio del chain de middlewares, después de seguridad (helmet)
 * pero antes de los guards de autenticación.
 *
 * Flujo:
 *   1. Valida/genera requestId
 *   2. Abre RequestContext.run()
 *   3. Los guards completan el actor dentro del contexto
 *   4. El logger y los decoradores leen el contexto
 */
@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction): void {
    const requestId = this.getOrGenerateRequestId(req);

    // Devuelve el requestId en la respuesta para que el cliente pueda correlacionar
    res.setHeader(REQUEST_ID_RESPONSE_HEADER, requestId);

    // Abre el contexto para toda la petición
    void RequestContext.run({ requestId }, () => {
      next();
    });
  }

  /**
   * Obtiene el requestId del header, valida que sea UUID, o genera uno nuevo.
   * Rechaza requestIds malformados (solo UUID son válidos).
   */
  private getOrGenerateRequestId(req: Request): string {
    const fromHeader = req.headers[REQUEST_ID_HEADER];

    if (typeof fromHeader === 'string' && UUID_PATTERN.test(fromHeader)) {
      return fromHeader;
    }

    // Genera uno nuevo (v7) si no viene o es inválido
    return randomUUID();
  }
}
