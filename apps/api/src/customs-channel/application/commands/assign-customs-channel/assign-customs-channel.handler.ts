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
import type { AssignCustomsChannelResultContract, ContainerStatus } from '@almacen/contracts';
import { ContainerAdminAuthorizer } from '../../../../containers/application/authorizers/container.authorizers';
import { CUSTOMS_CHANNEL_TOKENS } from '../../dependency-tokens/customs-channel.tokens';
import type {
  ContainerChannelState,
  ICustomsChannelRepository,
} from '../../ports/i-customs-channel-repository.interface';
import { AssignCustomsChannelCommand } from './assign-customs-channel.command';

@Injectable()
@Log()
@Authorize(ContainerAdminAuthorizer)
@Audit<AssignCustomsChannelCommand>({
  action: 'CUSTOMS_CHANNEL_ASSIGNED',
  resourceType: 'Container',
  resourceIdFrom: (cmd) => cmd.containerId,
})
@CommandHandler(AssignCustomsChannelCommand)
export class AssignCustomsChannelHandler
  implements ICommandHandler<AssignCustomsChannelCommand, AssignCustomsChannelResultContract>
{
  public constructor(
    @Inject(CUSTOMS_CHANNEL_TOKENS.REPOSITORY)
    private readonly repository: ICustomsChannelRepository,
  ) {}

  public async execute(
    command: AssignCustomsChannelCommand,
  ): Promise<Either<ErrorData, AssignCustomsChannelResultContract>> {
    const loaded = await this.repository.findContainerState(command.containerId);
    if (loaded.isLeft()) return Either.left(loaded.getLeft());

    const existing = this.mustExistContainer(loaded.getRight(), command.containerId);
    if (existing.isLeft()) return Either.left(existing.getLeft());

    const notAbandoned = this.mustNotBeInLegalAbandonment(existing.getRight());
    if (notAbandoned.isLeft()) return Either.left(notAbandoned.getLeft());

    const inYard = this.mustBeInYardOrInspection(notAbandoned.getRight());
    if (inYard.isLeft()) return Either.left(inYard.getLeft());

    const nextStatus: ContainerStatus =
      command.channel === 'GREEN' ? 'IN_YARD' : 'IN_INSPECTION';

    const updated = await this.repository.assignChannel(
      command.containerId,
      command.channel,
      nextStatus,
    );
    if (updated.isLeft()) return Either.left(updated.getLeft());

    const record = updated.getRight();
    return Either.right({
      containerId: record.id,
      siglas: record.siglas,
      customsChannel: command.channel,
      status: record.status,
      updatedAt: record.updatedAt.toISOString(),
    });
  }

  private mustExistContainer(
    container: ContainerChannelState | undefined,
    id: string,
  ): Either<ErrorData, ContainerChannelState> {
    if (!container) {
      return Either.left(
        AppErrorFactory.notFound(
          createApplicationContext('assignCustomsChannel', {
            resourceType: 'Container',
            resourceTargetId: id,
          }),
          APPLICATION_ERROR_MESSAGES.CONTAINER_NOT_FOUND,
        ),
      );
    }
    return Either.right(container);
  }

  private mustNotBeInLegalAbandonment(
    container: ContainerChannelState,
  ): Either<ErrorData, ContainerChannelState> {
    if (container.status === 'LEGAL_ABANDONMENT') {
      return Either.left(
        AppErrorFactory.conflict(
          createApplicationContext('assignCustomsChannel', {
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

  private mustBeInYardOrInspection(
    container: ContainerChannelState,
  ): Either<ErrorData, ContainerChannelState> {
    if (container.status !== 'IN_YARD' && container.status !== 'IN_INSPECTION') {
      return Either.left(
        AppErrorFactory.conflict(
          createApplicationContext('assignCustomsChannel', {
            resourceType: 'Container',
            resourceTargetId: container.siglas,
          }),
          APPLICATION_ERROR_MESSAGES.CONTAINER_MUST_BE_IN_YARD_FOR_CHANNEL,
          'CONTAINER_STATE_CONFLICT',
        ),
      );
    }
    return Either.right(container);
  }
}
