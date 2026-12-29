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
import type { TariffRateContract } from '@almacen/contracts';
import { AdminOrManagementAuthorizer } from '../../../../auth/application/authorizers/admin-or-management.authorizer';
import { BILLING_PROJECTION_TOKENS } from '../../dependency-tokens/billing-projection.tokens';
import type { IPreliquidationRepository } from '../../ports/i-preliquidation-repository.interface';
import { CreateTariffRateCommand } from './create-tariff-rate.command';

@Injectable()
@Log()
@Authorize(AdminOrManagementAuthorizer)
@Audit<CreateTariffRateCommand>({
  action: 'TARIFF_RATE_CREATED',
  resourceType: 'TariffRate',
  resourceIdFrom: (cmd) => cmd.code,
  warehouseIdFrom: (cmd) => cmd.warehouseId,
})
@CommandHandler(CreateTariffRateCommand)
export class CreateTariffRateHandler implements ICommandHandler<
  CreateTariffRateCommand,
  TariffRateContract
> {
  public constructor(
    @Inject(BILLING_PROJECTION_TOKENS.REPOSITORY)
    private readonly repository: IPreliquidationRepository,
    @Inject(APPLICATION_CORE_TOKENS.UTILS.ID_GENERATOR)
    private readonly idGenerator: IIdGenerator<string>,
  ) {}

  public async execute(
    command: CreateTariffRateCommand,
  ): Promise<Either<ErrorData, TariffRateContract>> {
    const saved = await this.repository.createTariffRate({
      id: this.idGenerator.generateId(),
      warehouseId: command.warehouseId,
      code: command.code,
      name: command.name,
      kind: command.kind,
      priceUsd: command.priceUsd,
    });

    if (saved.isLeft()) {
      const err = saved.getLeft();
      if (err.code === 'DUPLICATE_RESOURCE_CONSTRAINT') {
        return Either.left(
          AppErrorFactory.conflict(
            createApplicationContext('createTariffRate', {
              resourceType: 'TariffRate',
              resourceTargetId: command.code,
            }),
            APPLICATION_ERROR_MESSAGES.WAREHOUSE_ALREADY_EXISTS(command.code),
          ),
        );
      }
      return Either.left(err);
    }

    const r = saved.getRight();
    return Either.right({
      id: r.id,
      warehouseId: r.warehouseId,
      code: r.code,
      name: r.name,
      kind: r.kind,
      priceUsd: r.priceUsd,
      isActive: r.isActive,
      createdAt: r.createdAt.toISOString(),
    });
  }
}
