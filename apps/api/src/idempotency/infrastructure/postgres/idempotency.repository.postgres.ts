import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import { DatabaseType, ERROR_TOKENS } from '@core/errors';
import type { ErrorData, IDatabaseErrorContext, IInfrastructureErrorMapper } from '@core/errors';
import { PostgresClient } from '../../../database/infrastructure/postgres/client/postgres.client';
import type {
  CompleteIdempotencyKeyInput,
  CreateIdempotencyKeyInput,
  IIdempotencyRepository,
  IdempotencyRecord,
} from '../ports/i-idempotency-repository.interface';
import { IDEMPOTENCY_SQL } from './constants/idempotency.postgres-constants';

interface IdempotencyRow {
  idempotency_key: string;
  actor_scope: string;
  http_method: string;
  http_path: string;
  request_hash: string;
  status: 'IN_PROGRESS' | 'COMPLETED';
  response_status: number | null;
  response_body: unknown;
  expires_at: Date;
}

const DEFAULT_TTL_HOURS = 24;

@Injectable()
export class PostgresIdempotencyRepository implements IIdempotencyRepository {
  public constructor(
    private readonly db: PostgresClient,
    @Inject(ERROR_TOKENS.MAPPERS.POSTGRES)
    private readonly pgErrorMapper: IInfrastructureErrorMapper<unknown, IDatabaseErrorContext>,
  ) {}

  public findByKey(
    idempotencyKey: string,
    actorScope: string,
  ): Promise<Either<ErrorData, IdempotencyRecord | undefined>> {
    return Either.tryCatchAsync(
      async () => {
        const result = await this.db.query<IdempotencyRow>(IDEMPOTENCY_SQL.FIND_BY_KEY, [
          idempotencyKey,
          actorScope,
        ]);
        const row = result.rows[0];
        if (!row) return undefined;

        return {
          idempotencyKey: row.idempotency_key,
          actorScope: row.actor_scope,
          httpMethod: row.http_method,
          httpPath: row.http_path,
          requestHash: row.request_hash,
          status: row.status,
          responseStatus: row.response_status,
          responseBody: row.response_body,
          expiresAt: new Date(row.expires_at),
        };
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('findByKey')),
    );
  }

  public createInProgress(input: CreateIdempotencyKeyInput): Promise<Either<ErrorData, void>> {
    return Either.tryCatchAsync(
      async () => {
        await this.db.query(IDEMPOTENCY_SQL.INSERT_IN_PROGRESS, [
          input.idempotencyKey,
          input.actorScope,
          input.httpMethod,
          input.httpPath,
          input.requestHash,
          input.ttlHours ?? DEFAULT_TTL_HOURS,
        ]);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('createInProgress')),
    );
  }

  public markCompleted(input: CompleteIdempotencyKeyInput): Promise<Either<ErrorData, void>> {
    return Either.tryCatchAsync(
      async () => {
        await this.db.query(IDEMPOTENCY_SQL.MARK_COMPLETED, [
          input.idempotencyKey,
          input.actorScope,
          input.responseStatus,
          JSON.stringify(input.responseBody ?? null),
        ]);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('markCompleted')),
    );
  }

  public deleteByKey(idempotencyKey: string, actorScope: string): Promise<Either<ErrorData, void>> {
    return Either.tryCatchAsync(
      async () => {
        await this.db.query(IDEMPOTENCY_SQL.DELETE_BY_KEY, [idempotencyKey, actorScope]);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('deleteByKey')),
    );
  }

  public deleteExpired(): Promise<Either<ErrorData, number>> {
    return Either.tryCatchAsync(
      async () => {
        const result = await this.db.query(IDEMPOTENCY_SQL.DELETE_EXPIRED);
        return result.rowCount ?? 0;
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('deleteExpired')),
    );
  }

  private ctx(operation: string): IDatabaseErrorContext {
    return {
      databaseType: DatabaseType.POSTGRES,
      adapterName: PostgresIdempotencyRepository.name,
      portName: 'IIdempotencyRepository',
      operation,
      module: 'idempotency',
    };
  }
}
