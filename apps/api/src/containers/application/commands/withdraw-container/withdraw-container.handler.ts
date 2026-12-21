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
import { YardStaffOrOperationsAuthorizer } from '../../authorizers/container.authorizers';
import { CONTAINERS_TOKENS } from '../../dependency-tokens/containers.tokens';
import type {
  ContainerRecord,
  IContainerRepository,
} from '../../ports/i-container-repository.interface';
import {
  toContainerReadModel,
  type ContainerReadModel,
} from '../../dtos/queries/container.read-model.dto';
import { WithdrawContainerCommand } from './withdraw-container.command';

@Injectable()
@Log()
@Authorize(YardStaffOrOperationsAuthorizer)
@Audit<WithdrawContainerCommand>({
  action: 'CONTAINER_WITHDRAWN',
  resourceType: 'Container',
  resourceIdFrom: (cmd) => cmd.containerId,
})
@CommandHandler(WithdrawContainerCommand)
export class WithdrawContainerHandler implements ICommandHandler<
  WithdrawContainerCommand,
  ContainerReadModel
> {
  public constructor(
    @Inject(CONTAINERS_TOKENS.REPOSITORY)
    private readonly containerRepository: IContainerRepository,
  ) {}

  public async execute(
    command: WithdrawContainerCommand,
  ): Promise<Either<ErrorData, ContainerReadModel>> {
    const loaded = await this.containerRepository.findById(command.containerId);
    if (loaded.isLeft()) return Either.left(loaded.getLeft());

    const existing = this.mustExistContainer(loaded.getRight(), command.containerId);
    if (existing.isLeft()) return Either.left(existing.getLeft());

    const released = this.mustBeReleasedWithExitPass(existing.getRight());
    if (released.isLeft()) return Either.left(released.getLeft());

    const updated = await this.containerRepository.withdrawContainer(command.containerId);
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
          createApplicationContext('withdrawContainer', {
            resourceType: 'Container',
            resourceTargetId: containerId,
          }),
          APPLICATION_ERROR_MESSAGES.CONTAINER_NOT_FOUND,
        ),
      );
    }
    return Either.right(container);
  }

  private mustBeReleasedWithExitPass(
    container: ContainerRecord,
  ): Either<ErrorData, ContainerRecord> {
    if (container.status !== 'RELEASED' || !container.exitPassNumber) {
      return Either.left(
        AppErrorFactory.conflict(
          createApplicationContext('withdrawContainer', {
            resourceType: 'Container',
            resourceTargetId: container.siglas,
          }),
          APPLICATION_ERROR_MESSAGES.CONTAINER_MUST_BE_RELEASED_FOR_WITHDRAWAL,
          'CONTAINER_STATE_CONFLICT',
        ),
      );
    }
    return Either.right(container);
  }
}
