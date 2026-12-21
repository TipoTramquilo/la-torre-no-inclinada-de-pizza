/**
 * Inspired by quizzy-backend project
 * https://github.com/Franku03/quizzy-backend
 */

import { ErrorData } from '../error-data';
import { ErrorLayer } from '../error-layer.enum';
import type { IApplicationErrorContext } from '../error-contexts';
import type { ErrorCode } from '../problem-type';

export class AppErrorFactory {
  /**
   * Crea ErrorData: Recurso no encontrado en persistencia (404)
   *
   * El detalle publico por defecto es el generico del contrato
   * (`ItemNotFound` / `ResourceNotFound`: "El recurso solicitado no existe"). El modulo
   * que tiene un texto propio para su contrato lo pasa por `message`, como ya hacian
   * `conflict`, `forbidden` y `validation` con el suyo
   *
   * El tipo y el id del recurso no se pierden: viajan en el contexto, que es lo que se
   * registra en el log
   */
  public static notFound(context: IApplicationErrorContext, message?: string): ErrorData {
    return new ErrorData(
      'RESOURCE_NOT_FOUND',
      message ?? 'El recurso solicitado no existe',
      ErrorLayer.APPLICATION,
      {
        ...context,
        errorCategory: 'NOT_FOUND',
      },
    );
  }

  /**
   * Crea ErrorData: recurso que existio y ya no esta disponible (410)
   *
   * `code` se pasa y no es fijo a proposito: ese codigo es el `type` del Problem Details,
   * o sea el del contrato, y cada recurso declara el suyo (`item-expired`, `token-expired`).
   * Lo generico es la forma: capa application y categoria `GONE`
   */
  public static gone(
    context: IApplicationErrorContext,
    message: string,
    code: ErrorCode,
  ): ErrorData {
    return new ErrorData(code, message, ErrorLayer.APPLICATION, {
      ...context,
      errorCategory: 'GONE',
    });
  }

  /** Crea ErrorData: fallo interno inesperado (500), con el detalle que aporte el modulo */
  public static internal(context: IApplicationErrorContext, message: string): ErrorData {
    return new ErrorData('INTERNAL_SERVER_ERROR', message, ErrorLayer.APPLICATION, {
      ...context,
      errorCategory: 'INTERNAL',
    });
  }

  /**
   * Crea ErrorData: Actor autenticado pero sin permisos (403)
   *
   * Igual que `notFound`: el detalle generado es el de por defecto y el modulo que tiene
   * un texto propio lo pasa por `message`
   */
  public static unauthorized(context: IApplicationErrorContext, message?: string): ErrorData {
    const opName = context.operation ?? 'the requested action';
    const resource = context.resourceType ?? 'resource';
    const id = context.resourceTargetId ? ` (${context.resourceTargetId})` : '';
    const generated =
      `Actor ${context.actorId ?? 'anonymous'} is not authorized to execute ${opName} on ${resource}${id}`.trim();

    return new ErrorData('UNAUTHORIZED_ACCESS', message ?? generated, ErrorLayer.APPLICATION, {
      ...context,
      errorCategory: 'UNAUTHORIZED',
    });
  }

  /** Crea ErrorData: Acción prohibida por estado del recurso o políticas (403) */
  public static forbidden(context: IApplicationErrorContext, reason: string): ErrorData {
    const message = `Access Forbidden: ${reason}. (${context.resourceType ?? 'Resource'} ID: ${context.resourceTargetId ?? 'unknown'})`;

    return new ErrorData('ACCESS_FORBIDDEN', message, ErrorLayer.APPLICATION, {
      ...context,
      errorCategory: 'FORBIDDEN',
      metadata: { ...context.metadata, reason },
    });
  }

  /**
   * Crea ErrorData: conflicto (409)
   *
   * `code` es el `type` del Problem Details y lo declara el modulo que tiene el conflicto
   * (p. ej. `duplicate-item`); el default es el generico `STATE_CONFLICT`.
   * `message` es el `detail` textual del contrato
   */
  public static conflict(
    context: IApplicationErrorContext,
    message: string,
    code: ErrorCode = 'STATE_CONFLICT',
  ): ErrorData {
    return new ErrorData(code, message, ErrorLayer.APPLICATION, {
      ...context,
      errorCategory: 'CONFLICT',
    });
  }

  /**
   * Crea ErrorData: campos invalidos (422)
   * `validationDetails` (campo -> motivo) alimenta `invalid-params` en la respuesta
   */
  public static validation(
    context: IApplicationErrorContext,
    validationDetails: Record<string, string>,
  ): ErrorData {
    return new ErrorData(
      'VALIDATION_FAILED',
      'La solicitud contiene datos invalidos',
      ErrorLayer.APPLICATION,
      {
        ...context,
        errorCategory: 'VALIDATION',
        metadata: { ...context.metadata, validationDetails },
      },
    );
  }
}
