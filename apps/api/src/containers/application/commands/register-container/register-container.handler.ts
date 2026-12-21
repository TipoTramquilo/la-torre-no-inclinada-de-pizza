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
import { ContainerAdminAuthorizer } from '../../authorizers/container.authorizers';
import { CONTAINERS_TOKENS } from '../../dependency-tokens/containers.tokens';
import type { IContainerRepository } from '../../ports/i-container-repository.interface';
import {
  toContainerReadModel,
  type RegisterContainerResponse,
} from '../../dtos/queries/container.read-model.dto';
import { RegisterContainerCommand } from './register-container.command';

@Injectable()
@Log()
@Authorize(ContainerAdminAuthorizer)
@Audit<RegisterContainerCommand>({
  action: 'CONTAINER_REGISTERED',
  resourceType: 'Container',
  resourceIdFrom: (cmd) => cmd.siglas,
  warehouseIdFrom: (cmd) => cmd.warehouseId,
})
@CommandHandler(RegisterContainerCommand)
export class RegisterContainerHandler implements ICommandHandler<
  RegisterContainerCommand,
  RegisterContainerResponse
> {
  public constructor(
    @Inject(CONTAINERS_TOKENS.REPOSITORY)
    private readonly containerRepository: IContainerRepository,
    @Inject(APPLICATION_CORE_TOKENS.UTILS.ID_GENERATOR)
    private readonly idGenerator: IIdGenerator<string>,
  ) {}

  public async execute(
    command: RegisterContainerCommand,
  ): Promise<Either<ErrorData, RegisterContainerResponse>> {
    const saved = await this.containerRepository.create({
      id: this.idGenerator.generateId(),
      warehouseId: command.warehouseId,
      expedienteId: command.expedienteId,
      siglas: command.siglas,
      merchandiseType: command.merchandiseType,
      expectedSealCode: command.expectedSealCode,
    });

    if (saved.isLeft()) {
      const err = saved.getLeft();
      if (err.code === 'DUPLICATE_RESOURCE_CONSTRAINT') {
        return Either.left(
          AppErrorFactory.conflict(
            createApplicationContext('registerContainer', {
              resourceType: 'Container',
              resourceTargetId: command.siglas,
            }),
            APPLICATION_ERROR_MESSAGES.CONTAINER_ALREADY_IN_EXPEDIENTE(command.siglas),
          ),
        );
      }
      if (err.code === 'FOREIGN_KEY_CONSTRAINT') {
        return Either.left(
          AppErrorFactory.notFound(
            createApplicationContext('registerContainer', {
              resourceType: 'Expediente',
              resourceTargetId: command.expedienteId,
            }),
            APPLICATION_ERROR_MESSAGES.EXPEDIENTE_NOT_FOUND,
          ),
        );
      }
      return Either.left(err);
    }

    return Either.right(toContainerReadModel(saved.getRight()));
  }
}
