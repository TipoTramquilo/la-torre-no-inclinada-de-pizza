import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import { AppErrorFactory, createApplicationContext } from '@core/errors';
import type { ErrorData } from '@core/errors';
import { APPLICATION_ERROR_MESSAGES } from '@core/errors/contracts/application/application-error-messages';
import type { ICommandHandler } from '@core/application/cqrs/command-handler.interface';
import { CommandHandler } from '@core/infrastructure/cqrs/decorators/command-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { Authorize } from '@core/application/aspects/auth/authorize.decorator';
import { Audit } from '@core/application/aspects/audit/audit.decorator';
import { APPLICATION_CORE_TOKENS } from '@core/application/dependency-tokens/core.tokens';
import type { IIdGenerator } from '@core/application/ports/i-id-generator.interface';
import { EXCHANGE_RATE_TOKENS } from '../../../../exchange-rate/application/dependency-tokens/exchange-rate.tokens';
import type { IExchangeRateProvider } from '../../../../exchange-rate/application/ports/i-exchange-rate-provider.interface';
import { ContainerAdminAuthorizer } from '../../../../containers/application/authorizers/container.authorizers';
import { BILLING_PROJECTION_TOKENS } from '../../dependency-tokens/billing-projection.tokens';
import type { IPreliquidationRepository } from '../../ports/i-preliquidation-repository.interface';
import {
  toPreliquidationReadModel,
  type GeneratePreliquidationResponse,
} from '../../dtos/queries/preliquidation.read-model.dto';
import { GeneratePreliquidationCommand } from './generate-preliquidation.command';

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

@Injectable()
@Log()
@Authorize(ContainerAdminAuthorizer)
@Audit<GeneratePreliquidationCommand>({
  action: 'PRELIQUIDATION_GENERATED',
  resourceType: 'Preliquidation',
  resourceIdFrom: (cmd) => cmd.containerId,
  warehouseIdFrom: (cmd) => cmd.warehouseId,
})
@CommandHandler(GeneratePreliquidationCommand)
export class GeneratePreliquidationHandler implements ICommandHandler<
  GeneratePreliquidationCommand,
  GeneratePreliquidationResponse
> {
  public constructor(
    @Inject(BILLING_PROJECTION_TOKENS.REPOSITORY)
    private readonly repository: IPreliquidationRepository,
    @Inject(EXCHANGE_RATE_TOKENS.PROVIDER)
    private readonly exchangeRateProvider: IExchangeRateProvider,
    @Inject(APPLICATION_CORE_TOKENS.UTILS.ID_GENERATOR)
    private readonly idGenerator: IIdGenerator<string>,
  ) {}

  public async execute(
    command: GeneratePreliquidationCommand,
  ): Promise<Either<ErrorData, GeneratePreliquidationResponse>> {
    const subtotalUsd = round2(command.storageUsd + command.extraStorageUsd + command.servicesUsd);

    const validDiscount = this.mustNotExceedSubtotal(subtotalUsd, command.discountUsd);
    if (validDiscount.isLeft()) return Either.left(validDiscount.getLeft());

    const containerStatusResult = await this.repository.findContainerStatus(command.containerId);
    if (containerStatusResult.isLeft()) return Either.left(containerStatusResult.getLeft());

    const containerStatus = containerStatusResult.getRight();
    if (!containerStatus) {
      return Either.left(
        AppErrorFactory.notFound(
          createApplicationContext('generatePreliquidation', {
            resourceType: 'Container',
            resourceTargetId: command.containerId,
          }),
          APPLICATION_ERROR_MESSAGES.CONTAINER_NOT_FOUND,
        ),
      );
    }

    if (containerStatus === 'LEGAL_ABANDONMENT') {
      return Either.left(
        AppErrorFactory.conflict(
          createApplicationContext('generatePreliquidation', {
            resourceType: 'Container',
            resourceTargetId: command.containerId,
          }),
          APPLICATION_ERROR_MESSAGES.CONTAINER_IN_LEGAL_ABANDONMENT(command.containerId),
          'CONTAINER_LEGAL_ABANDONMENT',
        ),
      );
    }

    if (containerStatus !== 'IN_YARD' && containerStatus !== 'IN_INSPECTION') {
      return Either.left(
        AppErrorFactory.conflict(
          createApplicationContext('generatePreliquidation', {
            resourceType: 'Container',
            resourceTargetId: command.containerId,
          }),
          APPLICATION_ERROR_MESSAGES.PRELIQUIDATION_CONTAINER_NOT_IN_YARD,
        ),
      );
    }

    const rateResult = await this.exchangeRateProvider.getCurrent();
    if (rateResult.isLeft()) return Either.left(rateResult.getLeft());

    const bcv = rateResult.getRight();
    const totalUsd = round2(subtotalUsd - command.discountUsd);
    const totalVes = round2(totalUsd * bcv.rate);

    const saved = await this.repository.create({
      id: this.idGenerator.generateId(),
      warehouseId: command.warehouseId,
      containerId: command.containerId,
      storageUsd: command.storageUsd,
      extraStorageUsd: command.extraStorageUsd,
      servicesUsd: command.servicesUsd,
      discountUsd: command.discountUsd,
      totalUsd,
      exchangeRateBcv: bcv.rate,
      exchangeRateDate: bcv.date,
      totalVes,
    });

    if (saved.isLeft()) {
      const err = saved.getLeft();
      if (err.code === 'DUPLICATE_RESOURCE_CONSTRAINT') {
        return Either.left(
          AppErrorFactory.conflict(
            createApplicationContext('generatePreliquidation', {
              resourceType: 'Preliquidation',
              resourceTargetId: command.containerId,
            }),
            APPLICATION_ERROR_MESSAGES.PRELIQUIDATION_ALREADY_ACTIVE_FOR_CONTAINER,
          ),
        );
      }
      if (err.code === 'FOREIGN_KEY_CONSTRAINT') {
        return Either.left(
          AppErrorFactory.notFound(
            createApplicationContext('generatePreliquidation', {
              resourceType: 'Container',
              resourceTargetId: command.containerId,
            }),
            APPLICATION_ERROR_MESSAGES.CONTAINER_NOT_FOUND,
          ),
        );
      }
      return Either.left(err);
    }

    return Either.right(toPreliquidationReadModel(saved.getRight()));
  }

  private mustNotExceedSubtotal(subtotalUsd: number, discountUsd: number): Either<ErrorData, void> {
    if (discountUsd > subtotalUsd) {
      return Either.left(
        AppErrorFactory.validation(
          createApplicationContext('generatePreliquidation', {
            resourceType: 'Preliquidation',
          }),
          { discountUsd: APPLICATION_ERROR_MESSAGES.PRELIQUIDATION_DISCOUNT_EXCEEDS_SUBTOTAL },
        ),
      );
    }
    return Either.right(undefined);
  }
}
