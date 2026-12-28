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
import { AdminOrManagementAuthorizer } from '../../../../auth/application/authorizers/admin-or-management.authorizer';
import { BILLING_PROJECTION_TOKENS } from '../../dependency-tokens/billing-projection.tokens';
import type { IPreliquidationRepository } from '../../ports/i-preliquidation-repository.interface';
import { DeleteTariffRateCommand } from './delete-tariff-rate.command';

const PROTECTED_TARIFF_CODES = new Set(['STORAGE_BASE', 'STORAGE_EXTRA_DAY']);

@Injectable()
@Log()
@Authorize(AdminOrManagementAuthorizer)
@Audit<DeleteTariffRateCommand>({
  action: 'TARIFF_RATE_DELETED',
  resourceType: 'TariffRate',
  resourceIdFrom: (cmd) => cmd.id,
})
@CommandHandler(DeleteTariffRateCommand)
export class DeleteTariffRateHandler implements ICommandHandler<DeleteTariffRateCommand, void> {
  public constructor(
    @Inject(BILLING_PROJECTION_TOKENS.REPOSITORY)
    private readonly repository: IPreliquidationRepository,
  ) {}

  public async execute(command: DeleteTariffRateCommand): Promise<Either<ErrorData, void>> {
    const found = await this.repository.findTariffRateById(command.id);
    if (found.isLeft()) return Either.left(found.getLeft());

    const tariff = found.getRight();
    if (!tariff) {
      return Either.left(
        AppErrorFactory.notFound(
          createApplicationContext('deleteTariffRate', {
            resourceType: 'TariffRate',
            resourceTargetId: command.id,
          }),
          APPLICATION_ERROR_MESSAGES.TARIFF_RATE_NOT_FOUND,
        ),
      );
    }

    if (PROTECTED_TARIFF_CODES.has(tariff.code)) {
      return Either.left(
        AppErrorFactory.conflict(
          createApplicationContext('deleteTariffRate', {
            resourceType: 'TariffRate',
            resourceTargetId: tariff.code,
          }),
          APPLICATION_ERROR_MESSAGES.TARIFF_RATE_PROTECTED,
        ),
      );
    }

    const deleted = await this.repository.softDeleteTariffRate(command.id);
    if (deleted.isLeft()) return Either.left(deleted.getLeft());

    return Either.right(undefined);
  }
}
