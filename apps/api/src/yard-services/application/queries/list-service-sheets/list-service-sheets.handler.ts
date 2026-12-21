import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type { IQueryHandler } from '@core/application/cqrs/query-handler.interface';
import { QueryHandler } from '@core/infrastructure/cqrs/decorators/query-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { RequestContext } from '@core/infrastructure/context/request-context';
import type { ServiceSheetsPageContract } from '@almacen/contracts';
import { YARD_SERVICES_TOKENS } from '../../dependency-tokens/yard-services.tokens';
import type { IYardServicesRepository } from '../../ports/i-yard-services-repository.interface';
import { toServiceSheetReadModel } from '../../dtos/queries/service-sheet.read-model.dto';
import { ListServiceSheetsQuery } from './list-service-sheets.query';

@Injectable()
@Log()
@QueryHandler(ListServiceSheetsQuery)
export class ListServiceSheetsHandler implements IQueryHandler<
  ListServiceSheetsQuery,
  ServiceSheetsPageContract
> {
  public constructor(
    @Inject(YARD_SERVICES_TOKENS.REPOSITORY)
    private readonly repository: IYardServicesRepository,
  ) {}

  public async execute(
    query: ListServiceSheetsQuery,
  ): Promise<Either<ErrorData, ServiceSheetsPageContract>> {
    const actor = RequestContext.get()?.actor;
    const warehouseId = query.warehouseId ?? actor?.warehouseId;

    const loaded = await this.repository.findAllServiceSheets({
      warehouseId,
      status: query.status,
      sortOrder: query.sortOrder,
      search: query.search,
      limit: query.limit,
      cursor: query.cursor,
    });

    if (loaded.isLeft()) return Either.left(loaded.getLeft());
    const page = loaded.getRight();
    return Either.right({
      items: page.items.map(toServiceSheetReadModel),
      nextCursor: page.nextCursor,
      hasMore: page.hasMore,
      limit: page.limit,
      summary: page.summary,
    });
  }
}
