import type { IApplicationErrorContext } from '../error-contexts';

/**
 * Helper para crear contextos de error de aplicacion de forma consistente
 *
 * Centraliza la construccion de IApplicationErrorContext, evitando que cada
 * handler repita la estructura (tipo de recurso, id y operacion)
 */
export const createApplicationContext = (
  operation: string,
  params?: {
    resourceType?: string;
    resourceTargetId?: string;
    actorId?: string;
    [key: string]: unknown;
  },
): IApplicationErrorContext => {
  return {
    operation,
    resourceType: params?.resourceType,
    resourceTargetId: params?.resourceTargetId,
    actorId: params?.actorId,
  };
};
