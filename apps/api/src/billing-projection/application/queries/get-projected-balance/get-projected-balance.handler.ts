import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type { IQueryHandler } from '@core/application/cqrs/query-handler.interface';
import { QueryHandler } from '@core/infrastructure/cqrs/decorators/query-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { Authorize } from '@core/application/aspects/auth/authorize.decorator';
import { RequestContext } from '@core/infrastructure/context/request-context';
import type { ProjectedBalanceContract } from '@almacen/contracts';
import { AdminOrManagementAuthorizer } from '../../../../auth/application/authorizers/admin-or-management.authorizer';
import { EXCHANGE_RATE_TOKENS } from '../../../../exchange-rate/application/dependency-tokens/exchange-rate.tokens';
import type { IExchangeRateProvider } from '../../../../exchange-rate/application/ports/i-exchange-rate-provider.interface';
import { BILLING_PROJECTION_TOKENS } from '../../dependency-tokens/billing-projection.tokens';
import type { IPreliquidationRepository } from '../../ports/i-preliquidation-repository.interface';
import { GetProjectedBalanceQuery } from './get-projected-balance.query';

@Injectable()
@Log()
@Authorize(AdminOrManagementAuthorizer)
@QueryHandler(GetProjectedBalanceQuery)
export class GetProjectedBalanceHandler implements IQueryHandler<
  GetProjectedBalanceQuery,
  ProjectedBalanceContract
> {
  public constructor(
    @Inject(BILLING_PROJECTION_TOKENS.REPOSITORY)
    private readonly repository: IPreliquidationRepository,
    @Inject(EXCHANGE_RATE_TOKENS.PROVIDER)
    private readonly exchangeRateProvider: IExchangeRateProvider,
  ) {}

  public async execute(
    query: GetProjectedBalanceQuery,
  ): Promise<Either<ErrorData, ProjectedBalanceContract>> {
    const actor = RequestContext.get()?.actor;
    const summaryResult = await this.repository.getProjectedBalanceSummary(
      query.warehouseId ?? actor?.warehouseId,
    );
    if (summaryResult.isLeft()) return Either.left(summaryResult.getLeft());

    const rateResult = await this.exchangeRateProvider.getCurrent();
    if (rateResult.isLeft()) return Either.left(rateResult.getLeft());

    const summary = summaryResult.getRight();
    const bcv = rateResult.getRight();
    const netUsd =
      Math.round((summary.projectedRevenueUsd - summary.projectedExpenseUsd) * 100) / 100;

    return Either.right({
      projectedRevenueUsd: summary.projectedRevenueUsd,
      projectedExpenseUsd: summary.projectedExpenseUsd,
      projectedNetUsd: netUsd,
      exchangeRateBcv: bcv.rate,
      exchangeRateDate: bcv.date,
      projectedNetVes: Math.round(netUsd * bcv.rate * 100) / 100,
      inTransitContainers: summary.inTransitContainers,
      inYardContainers: summary.inYardContainers,
      preliquidatedContainers: summary.preliquidatedContainers,
      estimatedTransitAndYardRevenueUsd: summary.estimatedTransitAndYardRevenueUsd,
      byConsignee: summary.byConsignee,
      byCustomsAgent: summary.byCustomsAgent,
      byServiceType: summary.byServiceType,
    });
  }
}
