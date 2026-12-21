import { Inject, Injectable } from '@nestjs/common';
import type { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type { IQueryHandler } from '@core/application/cqrs/query-handler.interface';
import { QueryHandler } from '@core/infrastructure/cqrs/decorators/query-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { Authorize } from '@core/application/aspects/auth/authorize.decorator';
import { RequestContext } from '@core/infrastructure/context/request-context';
import type { HaulageSettlementSummaryContract } from '@almacen/contracts';
import { ContainerAdminAuthorizer } from '../../../../containers/application/authorizers/container.authorizers';
import { HAULAGES_TOKENS } from '../../dependency-tokens/haulages.tokens';
import type { IHaulageRepository } from '../../ports/i-haulage-repository.interface';
import { GetHaulageSettlementQuery } from './get-haulage-settlement.query';

@Injectable()
@Log()
@Authorize(ContainerAdminAuthorizer)
@QueryHandler(GetHaulageSettlementQuery)
export class GetHaulageSettlementHandler implements IQueryHandler<
  GetHaulageSettlementQuery,
  HaulageSettlementSummaryContract
> {
  public constructor(
    @Inject(HAULAGES_TOKENS.REPOSITORY)
    private readonly haulageRepository: IHaulageRepository,
  ) {}

  public execute(
    query: GetHaulageSettlementQuery,
  ): Promise<Either<ErrorData, HaulageSettlementSummaryContract>> {
    const actor = RequestContext.get()?.actor;
    return this.haulageRepository.getSettlementSummary(
      query.warehouseId ?? actor?.warehouseId,
      query.fromDate,
      query.toDate,
    );
  }
}
