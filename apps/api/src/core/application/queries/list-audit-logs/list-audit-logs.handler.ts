import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type { IQueryHandler } from '@core/application/cqrs/query-handler.interface';
import { QueryHandler } from '@core/infrastructure/cqrs/decorators/query-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { Authorize } from '@core/application/aspects/auth/authorize.decorator';
import { APPLICATION_CORE_TOKENS } from '@core/application/dependency-tokens/core.tokens';
import type { IAuditLogRepository } from '@core/application/aspects/audit/audit-log.repository.port';
import type { AuditLogsPageContract } from '@almacen/contracts';
import { AdminOrManagementAuthorizer } from '../../../../auth/application/authorizers/admin-or-management.authorizer';
import { ListAuditLogsQuery } from './list-audit-logs.query';

@Injectable()
@Log()
@Authorize(AdminOrManagementAuthorizer)
@QueryHandler(ListAuditLogsQuery)
export class ListAuditLogsHandler implements IQueryHandler<
  ListAuditLogsQuery,
  AuditLogsPageContract
> {
  public constructor(
    @Inject(APPLICATION_CORE_TOKENS.AUDIT.REPOSITORY)
    private readonly auditRepository: IAuditLogRepository,
  ) {}

  public async execute(
    query: ListAuditLogsQuery,
  ): Promise<Either<ErrorData, AuditLogsPageContract>> {
    if (!this.auditRepository.findRecent) {
      return Either.right({ items: [], nextCursor: null, hasMore: false, limit: query.limit });
    }

    const loaded = await this.auditRepository.findRecent({
      warehouseId: query.warehouseId,
      resourceType: query.resourceType,
      action: query.action,
      limit: query.limit,
      cursor: query.cursor,
    });

    if (loaded.isLeft()) return Either.left(loaded.getLeft());
    const page = loaded.getRight();

    return Either.right({
      items: page.items.map((entry) => ({
        id: entry.id,
        occurredAt: entry.occurredAt.toISOString(),
        warehouseId: entry.warehouseId,
        actorType: entry.actorType,
        actorId: entry.actorId,
        actorRole: entry.actorRole,
        action: entry.action,
        resourceType: entry.resourceType,
        resourceId: entry.resourceId,
        outcome: entry.outcome,
        errorCode: entry.errorCode,
        correlationId: entry.correlationId,
      })),
      nextCursor: page.nextCursor,
      hasMore: page.hasMore,
      limit: page.limit,
    });
  }
}
