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
import { APPLICATION_CORE_TOKENS } from '@core/application/dependency-tokens/core.tokens';
import type { IIdGenerator } from '@core/application/ports/i-id-generator.interface';
import { YardStaffOrOperationsAuthorizer } from '../../authorizers/container.authorizers';
import { CONTAINERS_TOKENS } from '../../dependency-tokens/containers.tokens';
import type {
  ContainerRecord,
  IContainerRepository,
} from '../../ports/i-container-repository.interface';
import {
  toContainerReadModel,
  type ReceiveContainerInYardResponse,
} from '../../dtos/queries/container.read-model.dto';
import { ReceiveContainerInYardCommand } from './receive-container-in-yard.command';

const RECEIVABLE_STATUSES = new Set(['ON_VESSEL', 'AT_PORT', 'IN_HAULAGE']);

@Injectable()
@Log()
@Authorize(YardStaffOrOperationsAuthorizer)
@Audit<ReceiveContainerInYardCommand>({
  action: 'CONTAINER_RECEIVED_IN_YARD',
  resourceType: 'Container',
  resourceIdFrom: (cmd) => cmd.containerId,
})
@CommandHandler(ReceiveContainerInYardCommand)
export class ReceiveContainerInYardHandler
  implements ICommandHandler<ReceiveContainerInYardCommand, ReceiveContainerInYardResponse>
{
  public constructor(
    @Inject(CONTAINERS_TOKENS.REPOSITORY)
    private readonly containerRepository: IContainerRepository,
    @Inject(APPLICATION_CORE_TOKENS.UTILS.ID_GENERATOR)
    private readonly idGenerator: IIdGenerator<string>,
  ) {}

  public async execute(
    command: ReceiveContainerInYardCommand,
  ): Promise<Either<ErrorData, ReceiveContainerInYardResponse>> {
    const loaded = await this.containerRepository.findById(command.containerId);
    if (loaded.isLeft()) return Either.left(loaded.getLeft());

    const existing = this.mustExistContainer(loaded.getRight(), command.containerId);
    if (existing.isLeft()) return Either.left(existing.getLeft());

    const receivable = this.mustBePendingReceipt(existing.getRight());
    if (receivable.isLeft()) return Either.left(receivable.getLeft());

    const container = receivable.getRight();
    const hasMismatch =
      command.observedSiglas !== container.siglas ||
      command.observedSealCode !== container.expectedSealCode;

    const updated = await this.containerRepository.receiveInYard({
      containerId: container.id,
      observedSiglas: command.observedSiglas,
      observedSealCode: command.observedSealCode,
      yardSlot: command.yardSlot,
      discrepancy: hasMismatch
        ? {
            id: this.idGenerator.generateId(),
            warehouseId: container.warehouseId,
            expectedSiglas: container.siglas,
            expectedSealCode: container.expectedSealCode,
            notes: command.notes,
          }
        : undefined,
    });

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
          createApplicationContext('receiveContainerInYard', {
            resourceType: 'Container',
            resourceTargetId: containerId,
          }),
          APPLICATION_ERROR_MESSAGES.CONTAINER_NOT_FOUND,
        ),
      );
    }
    return Either.right(container);
  }

  private mustBePendingReceipt(container: ContainerRecord): Either<ErrorData, ContainerRecord> {
    if (!RECEIVABLE_STATUSES.has(container.status)) {
      return Either.left(
        AppErrorFactory.conflict(
          createApplicationContext('receiveContainerInYard', {
            resourceType: 'Container',
            resourceTargetId: container.siglas,
          }),
          APPLICATION_ERROR_MESSAGES.CONTAINER_ALREADY_RECEIVED(container.siglas),
          'CONTAINER_STATE_CONFLICT',
        ),
      );
    }
    return Either.right(container);
  }
}
