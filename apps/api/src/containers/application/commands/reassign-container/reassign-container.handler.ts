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
import type { IContainerRepository } from '../../ports/i-container-repository.interface';
import {
  toContainerReadModel,
  type ContainerReadModel,
} from '../../dtos/queries/container.read-model.dto';
import { ReassignContainerCommand } from './reassign-container.command';

@Injectable()
@Log()
@Authorize(ContainerAdminAuthorizer)
@Audit<ReassignContainerCommand>({
  action: 'CONTAINER_REASSIGNED',
  resourceType: 'Container',
  resourceIdFrom: (cmd) => cmd.containerId,
})
@CommandHandler(ReassignContainerCommand)
export class ReassignContainerHandler
  implements ICommandHandler<ReassignContainerCommand, ContainerReadModel>
{
  public constructor(
    @Inject(CONTAINERS_TOKENS.REPOSITORY)
    private readonly containerRepository: IContainerRepository,
  ) {}

  public async execute(
    command: ReassignContainerCommand,
  ): Promise<Either<ErrorData, ContainerReadModel>> {
    const loaded = await this.containerRepository.findById(command.containerId);
    if (loaded.isLeft()) return Either.left(loaded.getLeft());

    const container = loaded.getRight();
    if (!container) {
      return Either.left(
        AppErrorFactory.notFound(
          createApplicationContext('reassignContainer', {
            resourceType: 'Container',
            resourceTargetId: command.containerId,
          }),
          APPLICATION_ERROR_MESSAGES.CONTAINER_NOT_FOUND,
        ),
      );
    }

    const updated = await this.containerRepository.reassignExpediente(
      command.containerId,
      command.targetExpedienteId,
    );
    if (updated.isLeft()) {
      const err = updated.getLeft();
      if (err.code === 'FOREIGN_KEY_CONSTRAINT') {
        return Either.left(
          AppErrorFactory.notFound(
            createApplicationContext('reassignContainer', {
              resourceType: 'Expediente',
              resourceTargetId: command.targetExpedienteId,
            }),
            APPLICATION_ERROR_MESSAGES.EXPEDIENTE_NOT_FOUND,
          ),
        );
      }
      return Either.left(err);
    }

    return Either.right(toContainerReadModel(updated.getRight()));
  }
}
