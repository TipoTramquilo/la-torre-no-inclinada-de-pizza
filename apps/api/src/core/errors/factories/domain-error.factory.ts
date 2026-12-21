/**
 * Inspired by quizzy-backend project
 * https://github.com/Franku03/quizzy-backend
 */

import { ErrorData } from '../error-data';
import { ErrorLayer } from '../error-layer.enum';
import type { IDomainErrorContext } from '../error-contexts';

export class DomainErrorFactory {
  /** Crea ErrorData: Recurso no encontrado (404) */
  public static notFound(context: IDomainErrorContext, message?: string): ErrorData {
    const defaultMsg = `${context.domainObjectType} with ID "${context.domainObjectId}" not found`;

    return new ErrorData('RESOURCE_NOT_FOUND', message ?? defaultMsg, ErrorLayer.DOMAIN, {
      ...context,
      errorCategory: 'NOT_FOUND',
    });
  }

  /** Crea ErrorData: Acceso no autorizado (403) */
  public static unauthorized(context: IDomainErrorContext, message?: string): ErrorData {
    const defaultMsg = `Actor ${context.actorId} not authorized to access ${context.domainObjectType}`;

    return new ErrorData('UNAUTHORIZED_ACCESS', message ?? defaultMsg, ErrorLayer.DOMAIN, {
      ...context,
      errorCategory: 'UNAUTHORIZED',
    });
  }

  /** Crea ErrorData: Fallo de validación de reglas de negocio (400) */
  public static validation(
    context: IDomainErrorContext,
    validationDetails: Record<string, string[]>,
    message?: string,
  ): ErrorData {
    const kind = context.domainObjectKind ?? 'Object';
    const fields = Object.keys(validationDetails).join(', ');
    const breadcrumb = context.rootAggregateName ? `${context.rootAggregateName} -> ` : '';
    const defaultMsg = `Validation failed for ${breadcrumb}${kind} "${context.domainObjectType}". Invalid fields: [${fields}]`;

    return new ErrorData('INVALID_DATA', message ?? defaultMsg, ErrorLayer.DOMAIN, {
      ...context,
      errorCategory: 'VALIDATION',
      metadata: { ...context.metadata, validationDetails },
    });
  }

  /** Crea ErrorData: Conflicto de estado (409) */
  public static conflict(
    context: IDomainErrorContext,
    conflictType: 'DUPLICATE' | 'STATE' | 'CONCURRENCY',
    message?: string,
  ): ErrorData {
    const defaultMsg = `${conflictType} conflict in ${context.domainObjectType}`;

    return new ErrorData(`${conflictType}_CONFLICT`, message ?? defaultMsg, ErrorLayer.DOMAIN, {
      ...context,
      errorCategory: 'CONFLICT',
      metadata: { ...context.metadata, conflictType },
    });
  }
}
