import { Controller, Get, Inject, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { APPLICATION_CORE_TOKENS } from '@core/application/dependency-tokens/core.tokens';
import type { QueryBusPort } from '@core/application/cqrs/query-bus.port';
import { ZodQuery } from '@core/infrastructure/pipes/zod-validation.pipe';
import type { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type { AuditLogsPageContract } from '@almacen/contracts';
import { AuthGuard } from '../../../auth/infrastructure/nest-js/auth.guard';
import { ListAuditLogsQuery } from '../../application/queries/list-audit-logs/list-audit-logs.query';

const GetAuditLogsSchema = z.strictObject({
  warehouseId: z.uuid().optional(),
  resourceType: z.string().trim().max(64).optional(),
  action: z.string().trim().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  cursor: z.uuid().optional(),
});

type GetAuditLogsDTO = z.infer<typeof GetAuditLogsSchema>;

@Controller('audit-logs')
@UseGuards(AuthGuard)
export class AuditLogsController {
  public constructor(
    @Inject(APPLICATION_CORE_TOKENS.BUS.QUERY)
    private readonly queryBus: QueryBusPort,
  ) {}

  @Get()
  public list(
    @ZodQuery(GetAuditLogsSchema) query: GetAuditLogsDTO,
  ): Promise<Either<ErrorData, AuditLogsPageContract>> {
    return this.queryBus.execute<ListAuditLogsQuery, AuditLogsPageContract>(
      new ListAuditLogsQuery({
        warehouseId: query.warehouseId,
        resourceType: query.resourceType,
        action: query.action,
        limit: query.limit,
        cursor: query.cursor,
      }),
    );
  }
}
