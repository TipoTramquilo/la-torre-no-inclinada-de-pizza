import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type { ICommandHandler } from '@core/application/cqrs/command-handler.interface';
import { CommandHandler } from '@core/infrastructure/cqrs/decorators/command-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { Authorize } from '@core/application/aspects/auth/authorize.decorator';
import { Audit } from '@core/application/aspects/audit/audit.decorator';
import { OperationsOrAdminAuthorizer } from '../../authorizers/expediente.authorizers';
import { EXPEDIENTES_TOKENS } from '../../dependency-tokens/expedientes.tokens';
import type { IExpedienteRepository } from '../../ports/i-expediente-repository.interface';
import { RegisterBatchSeniatRequestCommand } from './register-batch-seniat-request.command';

export interface RegisterBatchSeniatRequestResponse {
  updatedCount: number;
  seniatRequestNumber: string;
}

@Injectable()
@Log()
@Authorize(OperationsOrAdminAuthorizer)
@Audit<RegisterBatchSeniatRequestCommand>({
  action: 'EXPEDIENTE_BATCH_SENIAT_REGISTERED',
  resourceType: 'Expediente',
  resourceIdFrom: (cmd) => `${cmd.vesselName}:${cmd.voyageNumber}`,
})
@CommandHandler(RegisterBatchSeniatRequestCommand)
export class RegisterBatchSeniatRequestHandler implements ICommandHandler<
  RegisterBatchSeniatRequestCommand,
  RegisterBatchSeniatRequestResponse
> {
  public constructor(
    @Inject(EXPEDIENTES_TOKENS.REPOSITORY)
    private readonly expedienteRepository: IExpedienteRepository,
  ) {}

  public async execute(
    command: RegisterBatchSeniatRequestCommand,
  ): Promise<Either<ErrorData, RegisterBatchSeniatRequestResponse>> {
    const updated = await this.expedienteRepository.updateBatchSeniatRequest({
      warehouseId: command.warehouseId,
      vesselName: command.vesselName,
      voyageNumber: command.voyageNumber,
      seniatRequestNumber: command.seniatRequestNumber,
    });
    if (updated.isLeft()) return Either.left(updated.getLeft());

    return Either.right({
      updatedCount: updated.getRight(),
      seniatRequestNumber: command.seniatRequestNumber,
    });
  }
}
