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
import { OperationsOrAdminAuthorizer } from '../../authorizers/expediente.authorizers';
import { EXPEDIENTES_TOKENS } from '../../dependency-tokens/expedientes.tokens';
import type {
  ExpedienteRecord,
  IExpedienteRepository,
} from '../../ports/i-expediente-repository.interface';
import type { RegisterSeniatRequestResponse } from '../../dtos/commands/expediente.response.dto';
import { RegisterSeniatRequestCommand } from './register-seniat-request.command';

@Injectable()
@Log()
@Authorize(OperationsOrAdminAuthorizer)
@Audit<RegisterSeniatRequestCommand>({
  action: 'EXPEDIENTE_SENIAT_REGISTERED',
  resourceType: 'Expediente',
  resourceIdFrom: (cmd) => cmd.expedienteId,
})
@CommandHandler(RegisterSeniatRequestCommand)
export class RegisterSeniatRequestHandler
  implements ICommandHandler<RegisterSeniatRequestCommand, RegisterSeniatRequestResponse>
{
  public constructor(
    @Inject(EXPEDIENTES_TOKENS.REPOSITORY)
    private readonly expedienteRepository: IExpedienteRepository,
  ) {}

  public async execute(
    command: RegisterSeniatRequestCommand,
  ): Promise<Either<ErrorData, RegisterSeniatRequestResponse>> {
    const loaded = await this.expedienteRepository.findById(command.expedienteId);
    if (loaded.isLeft()) return Either.left(loaded.getLeft());

    const existing = this.mustExistExpediente(loaded.getRight(), command.expedienteId);
    if (existing.isLeft()) return Either.left(existing.getLeft());

    const validState = this.mustAllowSeniatRegistration(existing.getRight());
    if (validState.isLeft()) return Either.left(validState.getLeft());

    const updated = await this.expedienteRepository.updateSeniatRequest(
      command.expedienteId,
      command.seniatRequestNumber,
    );
    if (updated.isLeft()) return Either.left(updated.getLeft());

    const record = updated.getRight();
    return Either.right({
      id: record.id,
      warehouseId: record.warehouseId,
      correlative: record.correlative,
      masterBl: record.masterBl,
      vesselName: record.vesselName,
      voyageNumber: record.voyageNumber,
      shippingLine: record.shippingLine,
      entryModality: record.entryModality,
      cargoType: record.cargoType,
      customsAgentId: record.customsAgentId,
      consigneeName: record.consigneeName,
      seniatRequestNumber: record.seniatRequestNumber,
      status: record.status,
      houseBlsCount: record.houseBlsCount,
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
    });
  }

  private mustExistExpediente(
    expediente: ExpedienteRecord | undefined,
    expedienteId: string,
  ): Either<ErrorData, ExpedienteRecord> {
    if (!expediente) {
      return Either.left(
        AppErrorFactory.notFound(
          createApplicationContext('registerSeniatRequest', {
            resourceType: 'Expediente',
            resourceTargetId: expedienteId,
          }),
          APPLICATION_ERROR_MESSAGES.EXPEDIENTE_NOT_FOUND,
        ),
      );
    }
    return Either.right(expediente);
  }

  private mustAllowSeniatRegistration(
    expediente: ExpedienteRecord,
  ): Either<ErrorData, ExpedienteRecord> {
    if (expediente.status === 'CLOSED' || expediente.status === 'CANCELLED') {
      return Either.left(
        AppErrorFactory.conflict(
          createApplicationContext('registerSeniatRequest', {
            resourceType: 'Expediente',
            resourceTargetId: expediente.id,
          }),
          APPLICATION_ERROR_MESSAGES.EXPEDIENTE_CANNOT_REGISTER_SENIAT_IN_STATE,
        ),
      );
    }
    return Either.right(expediente);
  }
}
