import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import { DatabaseType, ERROR_TOKENS } from '@core/errors';
import type { ErrorData, IDatabaseErrorContext, IInfrastructureErrorMapper } from '@core/errors';
import type {
  AuditActorType,
  AuditLogEntry,
  AuditLogsPageResult,
  AuditOutcome,
  IAuditLogRepository,
  ListAuditLogsFilter,
} from '@core/application/aspects/audit/audit-log.repository.port';
import { PostgresClient } from '../client/postgres.client';
import { AUDIT_LOG_SQL } from './constants/audit-log.postgres-constants';

@Injectable()
export class PostgresAuditLogRepository implements IAuditLogRepository {
  public constructor(
    private readonly db: PostgresClient,
    @Inject(ERROR_TOKENS.MAPPERS.POSTGRES)
    private readonly pgErrorMapper: IInfrastructureErrorMapper<unknown, IDatabaseErrorContext>,
  ) {}

  public record(entry: AuditLogEntry): Promise<Either<ErrorData, void>> {
    const ctx: IDatabaseErrorContext = {
      databaseType: DatabaseType.POSTGRES,
      adapterName: 'PostgresAuditLogRepository',
      portName: 'IAuditLogRepository',
      operation: 'record',
      module: 'database',
    };

    return Either.tryCatchAsync(
      async () => {
        await this.db.query(AUDIT_LOG_SQL.INSERT, [
          entry.id,
          entry.occurredAt.toISOString(),
          entry.warehouseId,
          entry.actorType,
          entry.actorId,
          entry.actorRole,
          entry.action,
          entry.resourceType,
          entry.resourceId,
          entry.outcome,
          entry.errorCode,
          entry.correlationId,
          JSON.stringify(entry.payload),
        ]);
      },
      (error) => this.pgErrorMapper.toErrorData(error, ctx),
    );
  }

  public findRecent(filter: ListAuditLogsFilter): Promise<Either<ErrorData, AuditLogsPageResult>> {
    const ctx: IDatabaseErrorContext = {
      databaseType: DatabaseType.POSTGRES,
      adapterName: 'PostgresAuditLogRepository',
      portName: 'IAuditLogRepository',
      operation: 'findRecent',
      module: 'database',
    };

    const limit = Math.min(Math.max(filter.limit ?? 20, 1), 100);

    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<{
          id: string;
          occurred_at: Date;
          warehouse_id: string | null;
          actor_type: AuditActorType;
          actor_id: string | null;
          actor_role: string | null;
          action: string;
          resource_type: string;
          resource_id: string | null;
          outcome: AuditOutcome;
          error_code: string | null;
          correlation_id: string | null;
          payload: Record<string, unknown>;
        }>(AUDIT_LOG_SQL.FIND_RECENT, [
          filter.warehouseId ?? null,
          filter.resourceType ?? null,
          filter.action ?? null,
          filter.cursor ?? null,
          limit + 1,
        ]);

        const hasMore = res.rows.length > limit;
        const pageRows = hasMore ? res.rows.slice(0, limit) : res.rows;
        const items = pageRows.map((r) => ({
          id: r.id,
          occurredAt: new Date(r.occurred_at),
          warehouseId: r.warehouse_id,
          actorType: r.actor_type,
          actorId: r.actor_id,
          actorRole: r.actor_role,
          action: r.action,
          resourceType: r.resource_type,
          resourceId: r.resource_id,
          outcome: r.outcome,
          errorCode: r.error_code,
          correlationId: r.correlation_id,
          payload: r.payload ?? {},
        }));
        const nextCursor = hasMore ? (items.at(-1)?.id ?? null) : null;

        return { items, nextCursor, hasMore, limit };
      },
      (error) => this.pgErrorMapper.toErrorData(error, ctx),
    );
  }
}
