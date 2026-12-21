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
import { ContainerAdminAuthorizer } from '../../authorizers/container.authorizers';
import { CONTAINERS_TOKENS } from '../../dependency-tokens/containers.tokens';
import type {
  ContainerRecord,
  IContainerRepository,
} from '../../ports/i-container-repository.interface';
import {
  toContainerReadModel,
  type IssueExitPassResponse,
} from '../../dtos/queries/container.read-model.dto';
import { IssueExitPassCommand } from './issue-exit-pass.command';

@Injectable()
@Log()
@Authorize(ContainerAdminAuthorizer)
@Audit<IssueExitPassCommand>({
  action: 'CONTAINER_EXIT_PASS_ISSUED',
  resourceType: 'Container',
  resourceIdFrom: (cmd) => cmd.containerId,
})
@CommandHandler(IssueExitPassCommand)
export class IssueExitPassHandler implements ICommandHandler<
  IssueExitPassCommand,
  IssueExitPassResponse
> {
  public constructor(
    @Inject(CONTAINERS_TOKENS.REPOSITORY)
    private readonly containerRepository: IContainerRepository,
  ) {}

  public async execute(
    command: IssueExitPassCommand,
  ): Promise<Either<ErrorData, IssueExitPassResponse>> {
    const loaded = await this.containerRepository.findById(command.containerId);
    if (loaded.isLeft()) return Either.left(loaded.getLeft());

    const existing = this.mustExistContainer(loaded.getRight(), command.containerId);
    if (existing.isLeft()) return Either.left(existing.getLeft());

    const notAbandoned = this.mustNotBeInLegalAbandonment(existing.getRight());
    if (notAbandoned.isLeft()) return Either.left(notAbandoned.getLeft());

    const relocated = this.mustHaveSiduneaRelocation(notAbandoned.getRight());
    if (relocated.isLeft()) return Either.left(relocated.getLeft());

    const settledCheck = await this.containerRepository.hasSettledPreliquidation(
      command.containerId,
    );
    if (settledCheck.isLeft()) return Either.left(settledCheck.getLeft());

    const paid = this.mustHaveSettledPayment(relocated.getRight(), settledCheck.getRight());
    if (paid.isLeft()) return Either.left(paid.getLeft());

    const updated = await this.containerRepository.issueExitPass(
      command.containerId,
      command.planilla84Number,
      command.siduneaExitPassNumber,
      command.exitPassNumber,
    );
    if (updated.isLeft()) return Either.left(updated.getLeft());

    return Either.right(toContainerReadModel(updated.getRight()));
  }

  private mustExistContainer(
    container: ContainerRecord | undefined,
    containerId: string,
  ): Either<ErrorData, ContainerRecord> {
    if (!container) {
      return Either.left(
        AppErrorFactory.notFound(
          createApplicationContext('issueExitPass', {
            resourceType: 'Container',
            resourceTargetId: containerId,
          }),
          APPLICATION_ERROR_MESSAGES.CONTAINER_NOT_FOUND,
        ),
      );
    }
    return Either.right(container);
  }

  private mustNotBeInLegalAbandonment(
    container: ContainerRecord,
  ): Either<ErrorData, ContainerRecord> {
    if (container.status === 'LEGAL_ABANDONMENT') {
      return Either.left(
        AppErrorFactory.conflict(
          createApplicationContext('issueExitPass', {
            resourceType: 'Container',
            resourceTargetId: container.siglas,
          }),
          APPLICATION_ERROR_MESSAGES.CONTAINER_IN_LEGAL_ABANDONMENT(container.siglas),
          'CONTAINER_LEGAL_ABANDONMENT',
        ),
      );
    }
    return Either.right(container);
  }

  private mustHaveSiduneaRelocation(
    container: ContainerRecord,
  ): Either<ErrorData, ContainerRecord> {
    if (!container.siduneaRelocatedAt) {
      return Either.left(
        AppErrorFactory.conflict(
          createApplicationContext('issueExitPass', {
            resourceType: 'Container',
            resourceTargetId: container.siglas,
          }),
          APPLICATION_ERROR_MESSAGES.CONTAINER_SIDUNEA_REQUIRED_FOR_EXIT,
          'CONTAINER_STATE_CONFLICT',
        ),
      );
    }
    return Either.right(container);
  }

  private mustHaveSettledPayment(
    container: ContainerRecord,
    hasSettled: boolean,
  ): Either<ErrorData, ContainerRecord> {
    if (!hasSettled) {
      return Either.left(
        AppErrorFactory.conflict(
          createApplicationContext('issueExitPass', {
            resourceType: 'Container',
            resourceTargetId: container.siglas,
          }),
          APPLICATION_ERROR_MESSAGES.CONTAINER_PAYMENT_REQUIRED_FOR_EXIT,
          'CONTAINER_STATE_CONFLICT',
        ),
      );
    }
    return Either.right(container);
  }
}
