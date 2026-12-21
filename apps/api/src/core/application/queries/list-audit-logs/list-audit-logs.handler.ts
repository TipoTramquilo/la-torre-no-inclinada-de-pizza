import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type { IQueryHandler } from '@core/application/cqrs/query-handler.interface';
import { QueryHandler } from '@core/infrastructure/cqrs/decorators/query-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { Authorize } from '@core/application/aspects/auth/authorize.decorator';
import { APPLICATION_CORE_TOKENS } from '@core/application/dependency-tokens/core.tokens';
import type { IAuditLogRepository } from '@core/application/aspects/audit/audit-log.repository.port';
import type { AuditLogContract } from '@almacen/contracts';
import { AdminOrManagementAuthorizer } from '../../../../auth/application/authorizers/admin-or-management.authorizer';
import { ListAuditLogsQuery } from './list-audit-logs.query';

@Injectable()
@Log()
@Authorize(AdminOrManagementAuthorizer)
@QueryHandler(ListAuditLogsQuery)
export class ListAuditLogsHandler implements IQueryHandler<ListAuditLogsQuery, AuditLogContract[]> {
  public constructor(
    @Inject(APPLICATION_CORE_TOKENS.AUDIT.REPOSITORY)
    private readonly auditRepository: IAuditLogRepository,
  ) {}

  public async execute(query: ListAuditLogsQuery): Promise<Either<ErrorData, AuditLogContract[]>> {
    if (!this.auditRepository.findRecent) {
      return Either.right([]);
    }

    const loaded = await this.auditRepository.findRecent({
      warehouseId: query.warehouseId,
      resourceType: query.resourceType,
      action: query.action,
      limit: query.limit,
    });

    if (loaded.isLeft()) return Either.left(loaded.getLeft());

    return Either.right(
      loaded.getRight().map((entry) => ({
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
    );
  }
}
