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
import type { PositioningBatchContract } from '@almacen/contracts';
import { ContainerAdminAuthorizer } from '../../../../containers/application/authorizers/container.authorizers';
import { CUSTOMS_CHANNEL_TOKENS } from '../../dependency-tokens/customs-channel.tokens';
import type { ICustomsChannelRepository } from '../../ports/i-customs-channel-repository.interface';
import { CreatePositioningBatchCommand } from './create-positioning-batch.command';

@Injectable()
@Log()
@Authorize(ContainerAdminAuthorizer)
@Audit<CreatePositioningBatchCommand>({
  action: 'POSITIONING_BATCH_CREATED',
  resourceType: 'Positioning',
  resourceIdFrom: (cmd) => cmd.scheduledFor,
  warehouseIdFrom: (cmd) => cmd.warehouseId,
})
@CommandHandler(CreatePositioningBatchCommand)
export class CreatePositioningBatchHandler implements ICommandHandler<
  CreatePositioningBatchCommand,
  PositioningBatchContract
> {
  public constructor(
    @Inject(CUSTOMS_CHANNEL_TOKENS.REPOSITORY)
    private readonly repository: ICustomsChannelRepository,
    @Inject(APPLICATION_CORE_TOKENS.UTILS.ID_GENERATOR)
    private readonly idGenerator: IIdGenerator<string>,
  ) {}

  public async execute(
    command: CreatePositioningBatchCommand,
  ): Promise<Either<ErrorData, PositioningBatchContract>> {
    const saved = await this.repository.createPositioningBatch({
      batchId: this.idGenerator.generateId(),
      warehouseId: command.warehouseId,
      scheduledFor: command.scheduledFor,
      sourceFileName: command.sourceFileName,
      items: command.siglasList.map((siglas) => ({
        id: this.idGenerator.generateId(),
        siglas,
      })),
    });

    if (saved.isLeft()) {
      const err = saved.getLeft();
      if (err.code === 'DUPLICATE_RESOURCE_CONSTRAINT') {
        return Either.left(
          AppErrorFactory.conflict(
            createApplicationContext('createPositioningBatch', {
              resourceType: 'PositioningBatch',
              resourceTargetId: command.scheduledFor,
            }),
            APPLICATION_ERROR_MESSAGES.POSITIONING_BATCH_ALREADY_EXISTS_FOR_DATE(
              command.scheduledFor,
            ),
          ),
        );
      }
      return Either.left(err);
    }
    const batch = saved.getRight();
    return Either.right({
      id: batch.id,
      warehouseId: batch.warehouseId,
      scheduledFor: batch.scheduledFor,
      sourceFileName: batch.sourceFileName,
      totalRequested: batch.totalRequested,
      matchedInYard: batch.matchedInYard,
      notInYard: batch.notInYard,
      createdAt: batch.createdAt.toISOString(),
    });
  }
}
