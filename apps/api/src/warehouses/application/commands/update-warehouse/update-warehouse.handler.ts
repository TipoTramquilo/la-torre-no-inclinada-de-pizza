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
import { AdminOrManagementAuthorizer } from '../../../../auth/application/authorizers/admin-or-management.authorizer';
import { WAREHOUSES_TOKENS } from '../../dependency-tokens/warehouses.tokens';
import type { IWarehouseRepository } from '../../ports/i-warehouse-repository.interface';
import type { CreateWarehouseResponse } from '../../dtos/commands/create-warehouse.response.dto';
import { UpdateWarehouseCommand } from './update-warehouse.command';

@Injectable()
@Log()
@Authorize(AdminOrManagementAuthorizer)
@Audit<UpdateWarehouseCommand>({
  action: 'WAREHOUSE_UPDATED',
  resourceType: 'Warehouse',
  resourceIdFrom: (cmd) => cmd.warehouseId,
})
@CommandHandler(UpdateWarehouseCommand)
export class UpdateWarehouseHandler implements ICommandHandler<
  UpdateWarehouseCommand,
  CreateWarehouseResponse
> {
  public constructor(
    @Inject(WAREHOUSES_TOKENS.REPOSITORY)
    private readonly warehouseRepository: IWarehouseRepository,
  ) {}

  public async execute(
    command: UpdateWarehouseCommand,
  ): Promise<Either<ErrorData, CreateWarehouseResponse>> {
    const updated = await this.warehouseRepository.update({
      id: command.warehouseId,
      code: command.code,
      name: command.name,
      isActive: command.isActive,
    });

    if (updated.isLeft()) {
      const err = updated.getLeft();
      if (err.code === 'DUPLICATE_RESOURCE_CONSTRAINT' && command.code) {
        return Either.left(
          AppErrorFactory.conflict(
            createApplicationContext('updateWarehouse', {
              resourceType: 'Warehouse',
              resourceTargetId: command.code,
            }),
            APPLICATION_ERROR_MESSAGES.WAREHOUSE_ALREADY_EXISTS(command.code),
          ),
        );
      }
      return Either.left(err);
    }

    const wh = updated.getRight();
    if (!wh) {
      return Either.left(
        AppErrorFactory.notFound(
          createApplicationContext('updateWarehouse', {
            resourceType: 'Warehouse',
            resourceTargetId: command.warehouseId,
          }),
          APPLICATION_ERROR_MESSAGES.WAREHOUSE_NOT_FOUND,
        ),
      );
    }

    return Either.right({
      id: wh.id,
      code: wh.code,
      name: wh.name,
      isActive: wh.isActive,
      createdAt: wh.createdAt.toISOString(),
    });
  }
}
