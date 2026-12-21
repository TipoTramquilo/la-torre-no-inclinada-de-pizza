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
import { ContainerAdminAuthorizer } from '../../../../containers/application/authorizers/container.authorizers';
import { BILLING_PROJECTION_TOKENS } from '../../dependency-tokens/billing-projection.tokens';
import type {
  IPreliquidationRepository,
  PreliquidationRecord,
} from '../../ports/i-preliquidation-repository.interface';
import {
  toPreliquidationReadModel,
  type SettlePreliquidationResponse,
} from '../../dtos/queries/preliquidation.read-model.dto';
import { SettlePreliquidationCommand } from './settle-preliquidation.command';

@Injectable()
@Log()
@Authorize(ContainerAdminAuthorizer)
@Audit<SettlePreliquidationCommand>({
  action: 'PRELIQUIDATION_SETTLED',
  resourceType: 'Preliquidation',
  resourceIdFrom: (cmd) => cmd.preliquidationId,
})
@CommandHandler(SettlePreliquidationCommand)
export class SettlePreliquidationHandler
  implements ICommandHandler<SettlePreliquidationCommand, SettlePreliquidationResponse>
{
  public constructor(
    @Inject(BILLING_PROJECTION_TOKENS.REPOSITORY)
    private readonly repository: IPreliquidationRepository,
  ) {}

  public async execute(
    command: SettlePreliquidationCommand,
  ): Promise<Either<ErrorData, SettlePreliquidationResponse>> {
    const loaded = await this.repository.findById(command.preliquidationId);
    if (loaded.isLeft()) return Either.left(loaded.getLeft());

    const existing = this.mustExistPreliquidation(loaded.getRight(), command.preliquidationId);
    if (existing.isLeft()) return Either.left(existing.getLeft());

    const notSettled = this.mustNotBeAlreadySettled(existing.getRight());
    if (notSettled.isLeft()) return Either.left(notSettled.getLeft());

    const updated = await this.repository.markSettled(
      command.preliquidationId,
      command.paymentReference,
    );
    if (updated.isLeft()) return Either.left(updated.getLeft());

    return Either.right(toPreliquidationReadModel(updated.getRight()));
  }

  private mustExistPreliquidation(
    record: PreliquidationRecord | undefined,
    id: string,
  ): Either<ErrorData, PreliquidationRecord> {
    if (!record) {
      return Either.left(
        AppErrorFactory.notFound(
          createApplicationContext('settlePreliquidation', {
            resourceType: 'Preliquidation',
            resourceTargetId: id,
          }),
          APPLICATION_ERROR_MESSAGES.PRELIQUIDATION_NOT_FOUND,
        ),
      );
    }
    return Either.right(record);
  }

  private mustNotBeAlreadySettled(
    record: PreliquidationRecord,
  ): Either<ErrorData, PreliquidationRecord> {
    if (record.status === 'SETTLED') {
      return Either.left(
        AppErrorFactory.conflict(
          createApplicationContext('settlePreliquidation', {
            resourceType: 'Preliquidation',
            resourceTargetId: record.correlative,
          }),
          APPLICATION_ERROR_MESSAGES.PRELIQUIDATION_ALREADY_SETTLED,
          'PRELIQUIDATION_ALREADY_SETTLED',
        ),
      );
    }
    return Either.right(record);
  }
}
