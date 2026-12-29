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
import { YardStaffOrOperationsAuthorizer } from '../../../../containers/application/authorizers/container.authorizers';
import { HAULAGES_TOKENS } from '../../dependency-tokens/haulages.tokens';
import type { IHaulageRepository } from '../../ports/i-haulage-repository.interface';
import {
  toHaulageReadModel,
  type CreateHaulageResponse,
} from '../../dtos/queries/haulage.read-model.dto';
import { CreateHaulageCommand } from './create-haulage.command';

@Injectable()
@Log()
@Authorize(YardStaffOrOperationsAuthorizer)
@Audit<CreateHaulageCommand>({
  action: 'HAULAGE_CREATED',
  resourceType: 'Haulage',
  resourceIdFrom: (cmd) => cmd.containerId,
  warehouseIdFrom: (cmd) => cmd.warehouseId,
})
@CommandHandler(CreateHaulageCommand)
export class CreateHaulageHandler implements ICommandHandler<
  CreateHaulageCommand,
  CreateHaulageResponse
> {
  public constructor(
    @Inject(HAULAGES_TOKENS.REPOSITORY)
    private readonly haulageRepository: IHaulageRepository,
    @Inject(APPLICATION_CORE_TOKENS.UTILS.ID_GENERATOR)
    private readonly idGenerator: IIdGenerator<string>,
  ) {}

  public async execute(
    command: CreateHaulageCommand,
  ): Promise<Either<ErrorData, CreateHaulageResponse>> {
    const saved = await this.haulageRepository.create({
      id: this.idGenerator.generateId(),
      warehouseId: command.warehouseId,
      containerId: command.containerId,
      carrierType: command.carrierType,
      carrierName: command.carrierName,
      truckPlate: command.truckPlate,
      driverName: command.driverName,
      origin: command.origin,
      scheduledAt: command.scheduledAt,
      agreedCostUsd: command.agreedCostUsd,
    });

    if (saved.isLeft()) {
      const err = saved.getLeft();
      if (err.code === 'DUPLICATE_RESOURCE_CONSTRAINT') {
        return Either.left(
          AppErrorFactory.conflict(
            createApplicationContext('createHaulage', {
              resourceType: 'Haulage',
              resourceTargetId: command.containerId,
            }),
            APPLICATION_ERROR_MESSAGES.HAULAGE_ALREADY_EXISTS_FOR_CONTAINER,
          ),
        );
      }
      if (err.code === 'FOREIGN_KEY_CONSTRAINT') {
        return Either.left(
          AppErrorFactory.notFound(
            createApplicationContext('createHaulage', {
              resourceType: 'Container',
              resourceTargetId: command.containerId,
            }),
            APPLICATION_ERROR_MESSAGES.CONTAINER_NOT_FOUND,
          ),
        );
      }
      return Either.left(err);
    }

    return Either.right(toHaulageReadModel(saved.getRight()));
  }
}
