import type { IDomainErrorContext } from '../error-contexts';

/**
 * Helper para crear contextos de error de dominio de forma consistente
 *
 * Centraliza la construcción de IDomainErrorContext, evitando
 * la repetición de estructura en cada VO o Entity que valide
 */
export const createDomainContext = (
  domainObjectType: string,
  operation?: string,
  params?: {
    domainObjectId?: string;
    actorId?: string;
    domainObjectKind?: 'ValueObject' | 'Entity' | 'AggregateRoot' | 'DomainService';
    rootAggregateName?: string;
    rootAggregateId?: string;
    [key: string]: unknown;
  },
): IDomainErrorContext => {
  return {
    operation,
    domainObjectType,
    domainObjectId: params?.domainObjectId,
    actorId: params?.actorId,
    domainObjectKind: params?.domainObjectKind,
    rootAggregateName: params?.rootAggregateName,
    rootAggregateId: params?.rootAggregateId,
  };
};
