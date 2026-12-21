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
import type { PortContract } from '@almacen/contracts';
import { AdminOrManagementAuthorizer } from '../../../../auth/application/authorizers/admin-or-management.authorizer';
import { PORTS_TOKENS } from '../../dependency-tokens/ports.tokens';
import type { IPortRepository } from '../../ports/i-port-repository.interface';
import { CreatePortCommand } from './create-port.command';

@Injectable()
@Log()
@Authorize(AdminOrManagementAuthorizer)
@Audit<CreatePortCommand>({
  action: 'PORT_CREATED',
  resourceType: 'Port',
  resourceIdFrom: (cmd) => cmd.code,
})
@CommandHandler(CreatePortCommand)
export class CreatePortHandler implements ICommandHandler<CreatePortCommand, PortContract> {
  public constructor(
    @Inject(PORTS_TOKENS.REPOSITORY)
    private readonly portRepository: IPortRepository,
    @Inject(APPLICATION_CORE_TOKENS.UTILS.ID_GENERATOR)
    private readonly idGenerator: IIdGenerator<string>,
  ) {}

  public async execute(command: CreatePortCommand): Promise<Either<ErrorData, PortContract>> {
    const saved = await this.portRepository.create({
      id: this.idGenerator.generateId(),
      code: command.code,
      name: command.name,
      city: command.city,
    });

    if (saved.isLeft()) {
      const err = saved.getLeft();
      if (err.code === 'DUPLICATE_RESOURCE_CONSTRAINT') {
        return Either.left(
          AppErrorFactory.conflict(
            createApplicationContext('createPort', {
              resourceType: 'Port',
              resourceTargetId: command.code,
            }),
            APPLICATION_ERROR_MESSAGES.PORT_ALREADY_EXISTS(command.code),
          ),
        );
      }
      return Either.left(err);
    }

    const p = saved.getRight();
    return Either.right({
      id: p.id,
      code: p.code,
      name: p.name,
      city: p.city,
      isActive: p.isActive,
      createdAt: p.createdAt.toISOString(),
    });
  }
}
