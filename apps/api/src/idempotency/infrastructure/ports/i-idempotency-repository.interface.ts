import type { Either } from '@core/types';
import type { ErrorData } from '@core/errors';

export interface IdempotencyRecord {
  idempotencyKey: string;
  actorScope: string;
  httpMethod: string;
  httpPath: string;
  requestHash: string;
  status: 'IN_PROGRESS' | 'COMPLETED';
  responseStatus: number | null;
  responseBody: unknown;
  expiresAt: Date;
}

export interface CreateIdempotencyKeyInput {
  idempotencyKey: string;
  actorScope: string;
  httpMethod: string;
  httpPath: string;
  requestHash: string;
  ttlHours?: number;
}

export interface CompleteIdempotencyKeyInput {
  idempotencyKey: string;
  actorScope: string;
  responseStatus: number;
  responseBody: unknown;
}

export interface IIdempotencyRepository {
  findByKey(
    idempotencyKey: string,
    actorScope: string,
  ): Promise<Either<ErrorData, IdempotencyRecord | undefined>>;
  createInProgress(input: CreateIdempotencyKeyInput): Promise<Either<ErrorData, void>>;
  markCompleted(input: CompleteIdempotencyKeyInput): Promise<Either<ErrorData, void>>;
  deleteByKey(idempotencyKey: string, actorScope: string): Promise<Either<ErrorData, void>>;
  deleteExpired(): Promise<Either<ErrorData, number>>;
}
