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
import type { PortContract } from '@almacen/contracts';
import { AdminOrManagementAuthorizer } from '../../../../auth/application/authorizers/admin-or-management.authorizer';
import { PORTS_TOKENS } from '../../dependency-tokens/ports.tokens';
import type { IPortRepository } from '../../ports/i-port-repository.interface';
import { UpdatePortCommand } from './update-port.command';

@Injectable()
@Log()
@Authorize(AdminOrManagementAuthorizer)
@Audit<UpdatePortCommand>({
  action: 'PORT_UPDATED',
  resourceType: 'Port',
  resourceIdFrom: (cmd) => cmd.portId,
})
@CommandHandler(UpdatePortCommand)
export class UpdatePortHandler implements ICommandHandler<UpdatePortCommand, PortContract> {
  public constructor(
    @Inject(PORTS_TOKENS.REPOSITORY)
    private readonly portRepository: IPortRepository,
  ) {}

  public async execute(command: UpdatePortCommand): Promise<Either<ErrorData, PortContract>> {
    const updated = await this.portRepository.update({
      id: command.portId,
      code: command.code,
      name: command.name,
      city: command.city,
      isActive: command.isActive,
    });

    if (updated.isLeft()) {
      const err = updated.getLeft();
      if (err.code === 'DUPLICATE_RESOURCE_CONSTRAINT' && command.code) {
        return Either.left(
          AppErrorFactory.conflict(
            createApplicationContext('updatePort', {
              resourceType: 'Port',
              resourceTargetId: command.code,
            }),
            APPLICATION_ERROR_MESSAGES.PORT_ALREADY_EXISTS(command.code),
          ),
        );
      }
      return Either.left(err);
    }

    const p = updated.getRight();
    if (!p) {
      return Either.left(
        AppErrorFactory.notFound(
          createApplicationContext('updatePort', {
            resourceType: 'Port',
            resourceTargetId: command.portId,
          }),
          APPLICATION_ERROR_MESSAGES.PORT_NOT_FOUND,
        ),
      );
    }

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
