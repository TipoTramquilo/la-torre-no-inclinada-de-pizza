/**
 * Inspired by quizzy-backend project
 * https://github.com/Franku03/quizzy-backend
 *
 * Contextos de error por capa del sistema
 */

import type { DatabaseType } from './database-type.enum';

export interface IBaseErrorContext {
  operation?: string;
  actorId?: string;
  errorCategory?: string;
  metadata?: Record<string, unknown>;
}

export interface IDomainErrorContext extends IBaseErrorContext {
  domainObjectType: string;
  domainObjectKind?: 'ValueObject' | 'Entity' | 'AggregateRoot' | 'DomainService';
  domainObjectId?: string;
  rootAggregateName?: string;
  rootAggregateId?: string;
}

export interface IApplicationErrorContext extends IBaseErrorContext {
  resourceType?: string;
  resourceTargetId?: string;
}

export interface IInfrastructureErrorContext extends IBaseErrorContext {
  adapterName: string;
  portName: string;
  module?: string;
}

export interface IDatabaseErrorContext extends IInfrastructureErrorContext {
  databaseType: DatabaseType;
  collectionOrTable?: string;
  entityId?: string;
}

export type ErrorContext =
  | IDomainErrorContext
  | IApplicationErrorContext
  | IInfrastructureErrorContext
  | IDatabaseErrorContext;
