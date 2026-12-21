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
import type {
  IPreliquidationRepository,
  PreliquidationRecord,
} from '../../ports/i-preliquidation-repository.interface';
import {
  toPreliquidationReadModel,
  type PreliquidationReadModel,
} from '../../dtos/queries/preliquidation.read-model.dto';
import { CancelPreliquidationCommand } from './cancel-preliquidation.command';

@Injectable()
@Log()
@Authorize(AdminOrManagementAuthorizer)
@Audit<CancelPreliquidationCommand>({
  action: 'PRELIQUIDATION_CANCELLED',
  resourceType: 'Preliquidation',
  resourceIdFrom: (cmd) => cmd.preliquidationId,
})
@CommandHandler(CancelPreliquidationCommand)
export class CancelPreliquidationHandler implements ICommandHandler<
  CancelPreliquidationCommand,
  PreliquidationReadModel
> {
  public constructor(
    @Inject(BILLING_PROJECTION_TOKENS.REPOSITORY)
    private readonly repository: IPreliquidationRepository,
  ) {}

  public async execute(
    command: CancelPreliquidationCommand,
  ): Promise<Either<ErrorData, PreliquidationReadModel>> {
    const loaded = await this.repository.findById(command.preliquidationId);
    if (loaded.isLeft()) return Either.left(loaded.getLeft());

    const existing = this.mustExist(loaded.getRight(), command.preliquidationId);
    if (existing.isLeft()) return Either.left(existing.getLeft());

    const cancellable = this.mustBeCancellable(existing.getRight());
    if (cancellable.isLeft()) return Either.left(cancellable.getLeft());

    const updated = await this.repository.markCancelled(command.preliquidationId, command.reason);
    if (updated.isLeft()) return Either.left(updated.getLeft());

    return Either.right(toPreliquidationReadModel(updated.getRight()));
  }

  private mustExist(
    record: PreliquidationRecord | undefined,
    id: string,
  ): Either<ErrorData, PreliquidationRecord> {
    if (!record) {
      return Either.left(
        AppErrorFactory.notFound(
          createApplicationContext('cancelPreliquidation', {
            resourceType: 'Preliquidation',
            resourceTargetId: id,
          }),
          APPLICATION_ERROR_MESSAGES.PRELIQUIDATION_NOT_FOUND,
        ),
      );
    }
    return Either.right(record);
  }

  private mustBeCancellable(record: PreliquidationRecord): Either<ErrorData, PreliquidationRecord> {
    if (record.status === 'SETTLED') {
      return Either.left(
        AppErrorFactory.conflict(
          createApplicationContext('cancelPreliquidation', {
            resourceType: 'Preliquidation',
            resourceTargetId: record.correlative,
          }),
          APPLICATION_ERROR_MESSAGES.PRELIQUIDATION_CANNOT_CANCEL_SETTLED,
        ),
      );
    }
    if (record.status === 'CANCELLED') {
      return Either.left(
        AppErrorFactory.conflict(
          createApplicationContext('cancelPreliquidation', {
            resourceType: 'Preliquidation',
            resourceTargetId: record.correlative,
          }),
          APPLICATION_ERROR_MESSAGES.PRELIQUIDATION_ALREADY_CANCELLED,
        ),
      );
    }
    return Either.right(record);
  }
}
