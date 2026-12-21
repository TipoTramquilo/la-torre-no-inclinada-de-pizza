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
import { YARD_SERVICES_TOKENS } from '../../dependency-tokens/yard-services.tokens';
import type { IYardServicesRepository } from '../../ports/i-yard-services-repository.interface';
import {
  toSealingActResponse,
  type CreateSealingActResponse,
} from '../../dtos/queries/service-sheet.read-model.dto';
import { CreateSealingActCommand } from './create-sealing-act.command';

@Injectable()
@Log()
@Authorize(YardStaffOrOperationsAuthorizer)
@Audit<CreateSealingActCommand>({
  action: 'SEALING_ACT_ISSUED',
  resourceType: 'SealingAct',
  resourceIdFrom: (cmd) => cmd.containerId,
  warehouseIdFrom: (cmd) => cmd.warehouseId,
})
@CommandHandler(CreateSealingActCommand)
export class CreateSealingActHandler
  implements ICommandHandler<CreateSealingActCommand, CreateSealingActResponse>
{
  public constructor(
    @Inject(YARD_SERVICES_TOKENS.REPOSITORY)
    private readonly repository: IYardServicesRepository,
    @Inject(APPLICATION_CORE_TOKENS.UTILS.ID_GENERATOR)
    private readonly idGenerator: IIdGenerator<string>,
  ) {}

  public async execute(
    command: CreateSealingActCommand,
  ): Promise<Either<ErrorData, CreateSealingActResponse>> {
    const saved = await this.repository.createSealingAct({
      id: this.idGenerator.generateId(),
      warehouseId: command.warehouseId,
      containerId: command.containerId,
      previousSealCode: command.previousSealCode,
      newSealCode: command.newSealCode,
      reason: command.reason,
    });

    if (saved.isLeft()) {
      const err = saved.getLeft();
      if (err.code === 'FOREIGN_KEY_CONSTRAINT') {
        return Either.left(
          AppErrorFactory.notFound(
            createApplicationContext('createSealingAct', {
              resourceType: 'Container',
              resourceTargetId: command.containerId,
            }),
            APPLICATION_ERROR_MESSAGES.CONTAINER_NOT_FOUND,
          ),
        );
      }
      return Either.left(err);
    }

    return Either.right(toSealingActResponse(saved.getRight()));
  }
}
