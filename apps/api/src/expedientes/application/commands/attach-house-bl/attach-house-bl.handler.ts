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
import { OperationsOrAdminAuthorizer } from '../../authorizers/expediente.authorizers';
import { EXPEDIENTES_TOKENS } from '../../dependency-tokens/expedientes.tokens';
import type {
  ExpedienteRecord,
  IExpedienteRepository,
} from '../../ports/i-expediente-repository.interface';
import type { AttachHouseBlResponse } from '../../dtos/commands/expediente.response.dto';
import { AttachHouseBlCommand } from './attach-house-bl.command';

@Injectable()
@Log()
@Authorize(OperationsOrAdminAuthorizer)
@Audit<AttachHouseBlCommand>({
  action: 'HOUSE_BL_ATTACHED',
  resourceType: 'Expediente',
  resourceIdFrom: (cmd) => cmd.expedienteId,
})
@CommandHandler(AttachHouseBlCommand)
export class AttachHouseBlHandler
  implements ICommandHandler<AttachHouseBlCommand, AttachHouseBlResponse>
{
  public constructor(
    @Inject(EXPEDIENTES_TOKENS.REPOSITORY)
    private readonly expedienteRepository: IExpedienteRepository,
    @Inject(APPLICATION_CORE_TOKENS.UTILS.ID_GENERATOR)
    private readonly idGenerator: IIdGenerator<string>,
  ) {}

  public async execute(
    command: AttachHouseBlCommand,
  ): Promise<Either<ErrorData, AttachHouseBlResponse>> {
    const loaded = await this.expedienteRepository.findById(command.expedienteId);
    if (loaded.isLeft()) return Either.left(loaded.getLeft());

    const existing = this.mustExistExpediente(loaded.getRight(), command.expedienteId);
    if (existing.isLeft()) return Either.left(existing.getLeft());

    const consolidated = this.mustBeConsolidatedCargo(existing.getRight());
    if (consolidated.isLeft()) return Either.left(consolidated.getLeft());

    return this.attachHblToExpedienteInPostgres(command);
  }

  private mustExistExpediente(
    expediente: ExpedienteRecord | undefined,
    expedienteId: string,
  ): Either<ErrorData, ExpedienteRecord> {
    if (!expediente) {
      return Either.left(
        AppErrorFactory.notFound(
          createApplicationContext('attachHouseBl', {
            resourceType: 'Expediente',
            resourceTargetId: expedienteId,
          }),
          APPLICATION_ERROR_MESSAGES.EXPEDIENTE_NOT_FOUND,
        ),
      );
    }
    return Either.right(expediente);
  }

  private mustBeConsolidatedCargo(
    expediente: ExpedienteRecord,
  ): Either<ErrorData, ExpedienteRecord> {
    if (expediente.cargoType !== 'CONSOLIDATED') {
      return Either.left(
        AppErrorFactory.conflict(
          createApplicationContext('attachHouseBl', {
            resourceType: 'Expediente',
            resourceTargetId: expediente.id,
          }),
          APPLICATION_ERROR_MESSAGES.EXPEDIENTE_HOUSE_BL_ONLY_FOR_CONSOLIDATED,
        ),
      );
    }
    return Either.right(expediente);
  }

  private async attachHblToExpedienteInPostgres(
    command: AttachHouseBlCommand,
  ): Promise<Either<ErrorData, AttachHouseBlResponse>> {
    const saved = await this.expedienteRepository.attachHouseBl({
      id: this.idGenerator.generateId(),
      expedienteId: command.expedienteId,
      houseBlNumber: command.houseBlNumber,
      consigneeName: command.consigneeName,
      description: command.description,
    });

    if (saved.isLeft()) {
      const err = saved.getLeft();
      if (err.code === 'DUPLICATE_RESOURCE_CONSTRAINT') {
        return Either.left(
          AppErrorFactory.conflict(
            createApplicationContext('attachHouseBl', {
              resourceType: 'Expediente',
              resourceTargetId: command.expedienteId,
            }),
            APPLICATION_ERROR_MESSAGES.EXPEDIENTE_HOUSE_BL_ALREADY_EXISTS(command.houseBlNumber),
          ),
        );
      }
      return Either.left(err);
    }

    const hbl = saved.getRight();
    return Either.right({
      id: hbl.id,
      expedienteId: hbl.expedienteId,
      houseBlNumber: hbl.houseBlNumber,
      consigneeName: hbl.consigneeName,
      description: hbl.description,
      createdAt: hbl.createdAt.toISOString(),
    });
  }
}
