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
  type ContainerReadModel,
} from '../../dtos/queries/container.read-model.dto';
import { CancelContainerCommand } from './cancel-container.command';

@Injectable()
@Log()
@Authorize(ContainerAdminAuthorizer)
@Audit<CancelContainerCommand>({
  action: 'CONTAINER_CANCELLED',
  resourceType: 'Container',
  resourceIdFrom: (cmd) => cmd.containerId,
})
@CommandHandler(CancelContainerCommand)
export class CancelContainerHandler implements ICommandHandler<
  CancelContainerCommand,
  ContainerReadModel
> {
  public constructor(
    @Inject(CONTAINERS_TOKENS.REPOSITORY)
    private readonly containerRepository: IContainerRepository,
  ) {}

  public async execute(
    command: CancelContainerCommand,
  ): Promise<Either<ErrorData, ContainerReadModel>> {
    const loaded = await this.containerRepository.findById(command.containerId);
    if (loaded.isLeft()) return Either.left(loaded.getLeft());

    const existing = this.mustExistContainer(loaded.getRight(), command.containerId);
    if (existing.isLeft()) return Either.left(existing.getLeft());

    const cancellable = this.mustBeCancellable(existing.getRight());
    if (cancellable.isLeft()) return Either.left(cancellable.getLeft());

    const updated = await this.containerRepository.cancelContainer(
      command.containerId,
      command.reason,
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
          createApplicationContext('cancelContainer', {
            resourceType: 'Container',
            resourceTargetId: containerId,
          }),
          APPLICATION_ERROR_MESSAGES.CONTAINER_NOT_FOUND,
        ),
      );
    }
    return Either.right(container);
  }

  private mustBeCancellable(container: ContainerRecord): Either<ErrorData, ContainerRecord> {
    if (container.status === 'WITHDRAWN' || container.status === 'CANCELLED') {
      return Either.left(
        AppErrorFactory.conflict(
          createApplicationContext('cancelContainer', {
            resourceType: 'Container',
            resourceTargetId: container.siglas,
          }),
          APPLICATION_ERROR_MESSAGES.CONTAINER_CANNOT_CANCEL_IN_STATE,
          'CONTAINER_STATE_CONFLICT',
        ),
      );
    }
    return Either.right(container);
  }
}
