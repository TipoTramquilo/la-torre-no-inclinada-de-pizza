import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type { IQueryHandler } from '@core/application/cqrs/query-handler.interface';
import { QueryHandler } from '@core/infrastructure/cqrs/decorators/query-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import type { PortContract } from '@almacen/contracts';
import { PORTS_TOKENS } from '../../dependency-tokens/ports.tokens';
import type { IPortRepository } from '../../ports/i-port-repository.interface';
import { ListPortsQuery } from './list-ports.query';

@Injectable()
@Log()
@QueryHandler(ListPortsQuery)
export class ListPortsHandler implements IQueryHandler<ListPortsQuery, PortContract[]> {
  public constructor(
    @Inject(PORTS_TOKENS.REPOSITORY)
    private readonly portRepository: IPortRepository,
  ) {}

  public async execute(_query: ListPortsQuery): Promise<Either<ErrorData, PortContract[]>> {
    const res = await this.portRepository.findAll();
    if (res.isLeft()) return Either.left(res.getLeft());
    return Either.right(
      res.getRight().map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        city: p.city,
        isActive: p.isActive,
        createdAt: p.createdAt.toISOString(),
      })),
    );
  }
}
