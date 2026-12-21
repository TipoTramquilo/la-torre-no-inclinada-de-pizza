import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import { AppErrorFactory, createApplicationContext } from '@core/errors';
import type { ErrorData } from '@core/errors';
import { APPLICATION_ERROR_MESSAGES } from '@core/errors/contracts/application/application-error-messages';
import type { IQueryHandler } from '@core/application/cqrs/query-handler.interface';
import { QueryHandler } from '@core/infrastructure/cqrs/decorators/query-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { RequestContext } from '@core/infrastructure/context/request-context';
import type { ContainerAccruedChargesContract } from '@almacen/contracts';
import { EXCHANGE_RATE_TOKENS } from '../../../../exchange-rate/application/dependency-tokens/exchange-rate.tokens';
import type { IExchangeRateProvider } from '../../../../exchange-rate/application/ports/i-exchange-rate-provider.interface';
import { CONTAINERS_TOKENS } from '../../dependency-tokens/containers.tokens';
import type { IContainerRepository } from '../../ports/i-container-repository.interface';
import { GetContainerAccruedChargesQuery } from './get-container-accrued-charges.query';

const FREE_DAYS_LIMIT = 21;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

@Injectable()
@Log()
@QueryHandler(GetContainerAccruedChargesQuery)
export class GetContainerAccruedChargesHandler implements IQueryHandler<
  GetContainerAccruedChargesQuery,
  ContainerAccruedChargesContract
> {
  public constructor(
    @Inject(CONTAINERS_TOKENS.REPOSITORY)
    private readonly containerRepository: IContainerRepository,
    @Inject(EXCHANGE_RATE_TOKENS.PROVIDER)
    private readonly exchangeRateProvider: IExchangeRateProvider,
  ) {}

  public async execute(
    query: GetContainerAccruedChargesQuery,
  ): Promise<Either<ErrorData, ContainerAccruedChargesContract>> {
    const actor = RequestContext.get()?.actor;
    const customsAgentId = actor?.role === 'CUSTOMS_AGENT' ? actor.id : undefined;

    const loaded = await this.containerRepository.getAccruedChargesData(
      query.containerId,
      customsAgentId,
    );
    if (loaded.isLeft()) return Either.left(loaded.getLeft());

    const data = loaded.getRight();
    if (!data) {
      return Either.left(
        AppErrorFactory.notFound(
          createApplicationContext('getContainerAccruedCharges', {
            resourceType: 'Container',
            resourceTargetId: query.containerId,
          }),
          APPLICATION_ERROR_MESSAGES.CONTAINER_NOT_FOUND,
        ),
      );
    }

    const rateResult = await this.exchangeRateProvider.getCurrent();
    if (rateResult.isLeft()) return Either.left(rateResult.getLeft());
    const bcv = rateResult.getRight();

    const { container, baseStorageUsd, extraDayUsd, servicesUsd, latestPreliquidation } = data;
    let daysInYard = 0;
    if (container.receivedAt) {
      const end = container.withdrawnAt ? container.withdrawnAt.getTime() : Date.now();
      daysInYard = Math.max(0, Math.floor((end - container.receivedAt.getTime()) / MS_PER_DAY));
    }
    const extraDays = Math.max(0, daysInYard - FREE_DAYS_LIMIT);

    const storageUsd = latestPreliquidation
      ? latestPreliquidation.storageUsd
      : round2(baseStorageUsd);
    const extraStorageUsd = latestPreliquidation
      ? latestPreliquidation.extraStorageUsd
      : container.status === 'LEGAL_ABANDONMENT'
        ? 0
        : round2(extraDays * extraDayUsd);
    const resolvedServicesUsd = latestPreliquidation
      ? latestPreliquidation.servicesUsd
      : round2(servicesUsd);
    const bolipuertosUsd = latestPreliquidation ? latestPreliquidation.bolipuertosUsd : 0;
    const discountUsd = latestPreliquidation ? latestPreliquidation.discountUsd : 0;
    const totalUsd = latestPreliquidation
      ? latestPreliquidation.totalUsd
      : round2(
          Math.max(
            0,
            storageUsd + extraStorageUsd + resolvedServicesUsd + bolipuertosUsd - discountUsd,
          ),
        );

    return Either.right({
      containerId: container.id,
      siglas: container.siglas,
      status: container.status,
      daysInYard,
      extraDays,
      storageUsd,
      extraStorageUsd,
      servicesUsd: resolvedServicesUsd,
      bolipuertosUsd,
      discountUsd,
      totalUsd,
      exchangeRateBcv: bcv.rate,
      exchangeRateDate: bcv.date,
      totalVes: round2(totalUsd * bcv.rate),
      preliquidationId: latestPreliquidation?.id ?? null,
      preliquidationCorrelative: latestPreliquidation?.correlative ?? null,
      preliquidationStatus: latestPreliquidation?.status ?? null,
    });
  }
}
