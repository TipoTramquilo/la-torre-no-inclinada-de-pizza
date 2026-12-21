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
import { AdminOrManagementAuthorizer } from '../../../../auth/application/authorizers/admin-or-management.authorizer';
import { WAREHOUSES_TOKENS } from '../../dependency-tokens/warehouses.tokens';
import type { IWarehouseRepository } from '../../ports/i-warehouse-repository.interface';
import type { CreateWarehouseResponse } from '../../dtos/commands/create-warehouse.response.dto';
import { CreateWarehouseCommand } from './create-warehouse.command';

@Injectable()
@Log()
@Authorize(AdminOrManagementAuthorizer)
@Audit<CreateWarehouseCommand>({
  action: 'WAREHOUSE_CREATED',
  resourceType: 'Warehouse',
  resourceIdFrom: (cmd) => cmd.code,
})
@CommandHandler(CreateWarehouseCommand)
export class CreateWarehouseHandler
  implements ICommandHandler<CreateWarehouseCommand, CreateWarehouseResponse>
{
  public constructor(
    @Inject(WAREHOUSES_TOKENS.REPOSITORY)
    private readonly warehouseRepository: IWarehouseRepository,
    @Inject(APPLICATION_CORE_TOKENS.UTILS.ID_GENERATOR)
    private readonly idGenerator: IIdGenerator<string>,
  ) {}

  public async execute(
    command: CreateWarehouseCommand,
  ): Promise<Either<ErrorData, CreateWarehouseResponse>> {
    const saved = await this.warehouseRepository.create({
      id: this.idGenerator.generateId(),
      code: command.code,
      name: command.name,
    });

    if (saved.isLeft()) {
      const err = saved.getLeft();
      if (err.code === 'DUPLICATE_RESOURCE_CONSTRAINT') {
        return Either.left(
          AppErrorFactory.conflict(
            createApplicationContext('createWarehouse', {
              resourceType: 'Warehouse',
              resourceTargetId: command.code,
            }),
            APPLICATION_ERROR_MESSAGES.WAREHOUSE_ALREADY_EXISTS(command.code),
          ),
        );
      }
      return Either.left(err);
    }

    const wh = saved.getRight();
    return Either.right({
      id: wh.id,
      code: wh.code,
      name: wh.name,
      isActive: wh.isActive,
      createdAt: wh.createdAt.toISOString(),
    });
  }
}
