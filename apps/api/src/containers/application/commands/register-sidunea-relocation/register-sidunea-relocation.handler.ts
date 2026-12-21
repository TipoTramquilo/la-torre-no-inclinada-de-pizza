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
  type RegisterSiduneaRelocationResponse,
} from '../../dtos/queries/container.read-model.dto';
import { RegisterSiduneaRelocationCommand } from './register-sidunea-relocation.command';

@Injectable()
@Log()
@Authorize(ContainerAdminAuthorizer)
@Audit<RegisterSiduneaRelocationCommand>({
  action: 'CONTAINER_SIDUNEA_RELOCATED',
  resourceType: 'Container',
  resourceIdFrom: (cmd) => cmd.containerId,
})
@CommandHandler(RegisterSiduneaRelocationCommand)
export class RegisterSiduneaRelocationHandler
  implements ICommandHandler<RegisterSiduneaRelocationCommand, RegisterSiduneaRelocationResponse>
{
  public constructor(
    @Inject(CONTAINERS_TOKENS.REPOSITORY)
    private readonly containerRepository: IContainerRepository,
  ) {}

  public async execute(
    command: RegisterSiduneaRelocationCommand,
  ): Promise<Either<ErrorData, RegisterSiduneaRelocationResponse>> {
    const loaded = await this.containerRepository.findById(command.containerId);
    if (loaded.isLeft()) return Either.left(loaded.getLeft());

    const existing = this.mustExistContainer(loaded.getRight(), command.containerId);
    if (existing.isLeft()) return Either.left(existing.getLeft());

    const notAbandoned = this.mustNotBeInLegalAbandonment(existing.getRight());
    if (notAbandoned.isLeft()) return Either.left(notAbandoned.getLeft());

    const inYard = this.mustBeInYard(notAbandoned.getRight());
    if (inYard.isLeft()) return Either.left(inYard.getLeft());

    const updated = await this.containerRepository.registerSiduneaRelocation(
      command.containerId,
      command.siduneaReference,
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
          createApplicationContext('registerSiduneaRelocation', {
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
          createApplicationContext('registerSiduneaRelocation', {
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

  private mustBeInYard(container: ContainerRecord): Either<ErrorData, ContainerRecord> {
    if (container.status !== 'IN_YARD' && container.status !== 'IN_INSPECTION') {
      return Either.left(
        AppErrorFactory.conflict(
          createApplicationContext('registerSiduneaRelocation', {
            resourceType: 'Container',
            resourceTargetId: container.siglas,
          }),
          APPLICATION_ERROR_MESSAGES.CONTAINER_MUST_BE_IN_YARD_FOR_SIDUNEA,
          'CONTAINER_STATE_CONFLICT',
        ),
      );
    }
    return Either.right(container);
  }
}
