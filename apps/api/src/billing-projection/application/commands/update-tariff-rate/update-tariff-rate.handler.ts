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
import type { TariffRateContract } from '@almacen/contracts';
import { AdminOrManagementAuthorizer } from '../../../../auth/application/authorizers/admin-or-management.authorizer';
import { BILLING_PROJECTION_TOKENS } from '../../dependency-tokens/billing-projection.tokens';
import type { IPreliquidationRepository } from '../../ports/i-preliquidation-repository.interface';
import { UpdateTariffRateCommand } from './update-tariff-rate.command';

@Injectable()
@Log()
@Authorize(AdminOrManagementAuthorizer)
@Audit<UpdateTariffRateCommand>({
  action: 'TARIFF_RATE_UPDATED',
  resourceType: 'TariffRate',
  resourceIdFrom: (cmd) => cmd.id,
})
@CommandHandler(UpdateTariffRateCommand)
export class UpdateTariffRateHandler implements ICommandHandler<
  UpdateTariffRateCommand,
  TariffRateContract
> {
  public constructor(
    @Inject(BILLING_PROJECTION_TOKENS.REPOSITORY)
    private readonly repository: IPreliquidationRepository,
  ) {}

  public async execute(
    command: UpdateTariffRateCommand,
  ): Promise<Either<ErrorData, TariffRateContract>> {
    const updated = await this.repository.updateTariffRate({
      id: command.id,
      name: command.name,
      priceUsd: command.priceUsd,
      isActive: command.isActive,
    });
    if (updated.isLeft()) return Either.left(updated.getLeft());

    const r = updated.getRight();
    if (!r) {
      return Either.left(
        AppErrorFactory.notFound(
          createApplicationContext('updateTariffRate', {
            resourceType: 'TariffRate',
            resourceTargetId: command.id,
          }),
          APPLICATION_ERROR_MESSAGES.TARIFF_RATE_NOT_FOUND,
        ),
      );
    }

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
