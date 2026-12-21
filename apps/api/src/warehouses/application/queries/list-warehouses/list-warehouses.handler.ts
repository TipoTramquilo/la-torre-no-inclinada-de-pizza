import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type { IQueryHandler } from '@core/application/cqrs/query-handler.interface';
import { QueryHandler } from '@core/infrastructure/cqrs/decorators/query-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { WAREHOUSES_TOKENS } from '../../dependency-tokens/warehouses.tokens';
import type { IWarehouseRepository } from '../../ports/i-warehouse-repository.interface';
import type { WarehouseReadModel } from '../../dtos/queries/warehouse.read-model.dto';
import { ListWarehousesQuery } from './list-warehouses.query';

@Injectable()
@Log()
@QueryHandler(ListWarehousesQuery)
export class ListWarehousesHandler
  implements IQueryHandler<ListWarehousesQuery, WarehouseReadModel[]>
{
  public constructor(
    @Inject(WAREHOUSES_TOKENS.REPOSITORY)
    private readonly warehouseRepository: IWarehouseRepository,
  ) {}

  public async execute(): Promise<Either<ErrorData, WarehouseReadModel[]>> {
    const loaded = await this.warehouseRepository.findAll();
    if (loaded.isLeft()) return Either.left(loaded.getLeft());

    return Either.right(
      loaded.getRight().map((wh) => ({
        id: wh.id,
        code: wh.code,
        name: wh.name,
        isActive: wh.isActive,
        createdAt: wh.createdAt.toISOString(),
      })),
    );
  }
}
