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
import type { HaulageMilestone, HaulageStatus } from '@almacen/contracts';
import { YardStaffOrOperationsAuthorizer } from '../../../../containers/application/authorizers/container.authorizers';
import { HAULAGES_TOKENS } from '../../dependency-tokens/haulages.tokens';
import type { HaulageRecord, IHaulageRepository } from '../../ports/i-haulage-repository.interface';
import {
  toHaulageReadModel,
  type AdvanceHaulageMilestoneResponse,
} from '../../dtos/queries/haulage.read-model.dto';
import { AdvanceHaulageMilestoneCommand } from './advance-haulage-milestone.command';

const NEXT_MILESTONE: Record<HaulageStatus, HaulageMilestone | null> = {
  SCHEDULED: 'DEPARTED',
  DEPARTED: 'LOADED',
  LOADED: 'RETURNING',
  RETURNING: 'ARRIVED_AT_YARD',
  ARRIVED_AT_YARD: null,
};

@Injectable()
@Log()
@Authorize(YardStaffOrOperationsAuthorizer)
@Audit<AdvanceHaulageMilestoneCommand>({
  action: 'HAULAGE_MILESTONE_ADVANCED',
  resourceType: 'Haulage',
  resourceIdFrom: (cmd) => cmd.haulageId,
})
@CommandHandler(AdvanceHaulageMilestoneCommand)
export class AdvanceHaulageMilestoneHandler
  implements ICommandHandler<AdvanceHaulageMilestoneCommand, AdvanceHaulageMilestoneResponse>
{
  public constructor(
    @Inject(HAULAGES_TOKENS.REPOSITORY)
    private readonly haulageRepository: IHaulageRepository,
  ) {}

  public async execute(
    command: AdvanceHaulageMilestoneCommand,
  ): Promise<Either<ErrorData, AdvanceHaulageMilestoneResponse>> {
    const loaded = await this.haulageRepository.findById(command.haulageId);
    if (loaded.isLeft()) return Either.left(loaded.getLeft());

    const existing = this.mustExistHaulage(loaded.getRight(), command.haulageId);
    if (existing.isLeft()) return Either.left(existing.getLeft());

    const valid = this.mustBeValidMilestoneTransition(existing.getRight(), command.milestone);
    if (valid.isLeft()) return Either.left(valid.getLeft());

    const updated = await this.haulageRepository.advanceMilestone(
      command.haulageId,
      command.milestone,
    );
    if (updated.isLeft()) return Either.left(updated.getLeft());

    return Either.right(toHaulageReadModel(updated.getRight()));
  }

  private mustExistHaulage(
    haulage: HaulageRecord | undefined,
    haulageId: string,
  ): Either<ErrorData, HaulageRecord> {
    if (!haulage) {
      return Either.left(
        AppErrorFactory.notFound(
          createApplicationContext('advanceHaulageMilestone', {
            resourceType: 'Haulage',
            resourceTargetId: haulageId,
          }),
          APPLICATION_ERROR_MESSAGES.HAULAGE_NOT_FOUND,
        ),
      );
    }
    return Either.right(haulage);
  }

  private mustBeValidMilestoneTransition(
    haulage: HaulageRecord,
    target: HaulageMilestone,
  ): Either<ErrorData, HaulageRecord> {
    const expectedNext = NEXT_MILESTONE[haulage.status];
    if (expectedNext !== target) {
      return Either.left(
        AppErrorFactory.conflict(
          createApplicationContext('advanceHaulageMilestone', {
            resourceType: 'Haulage',
            resourceTargetId: haulage.id,
          }),
          APPLICATION_ERROR_MESSAGES.HAULAGE_INVALID_MILESTONE_TRANSITION(haulage.status, target),
        ),
      );
    }
    return Either.right(haulage);
  }
}
