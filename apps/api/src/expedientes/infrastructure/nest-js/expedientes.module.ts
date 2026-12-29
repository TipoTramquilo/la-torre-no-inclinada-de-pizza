import { Module } from '@nestjs/common';
import { EXPEDIENTES_TOKENS } from '../../application/dependency-tokens/expedientes.tokens';
import {
  CreateExpedienteAuthorizer,
  OperationsOrAdminAuthorizer,
} from '../../application/authorizers/expediente.authorizers';
import { CreateExpedienteHandler } from '../../application/commands/create-expediente/create-expediente.handler';
import { AttachHouseBlHandler } from '../../application/commands/attach-house-bl/attach-house-bl.handler';
import { RegisterSeniatRequestHandler } from '../../application/commands/register-seniat-request/register-seniat-request.handler';
import { RegisterBatchSeniatRequestHandler } from '../../application/commands/register-batch-seniat-request/register-batch-seniat-request.handler';
import { UpdateExpedienteModalityHandler } from '../../application/commands/update-expediente-modality/update-expediente-modality.handler';
import { ListExpedientesHandler } from '../../application/queries/list-expedientes/list-expedientes.handler';
import { ListConsolidatedRequestsHandler } from '../../application/queries/list-consolidated-requests/list-consolidated-requests.handler';
import { ListConsolidatedContainersHandler } from '../../application/queries/list-consolidated-containers/list-consolidated-containers.handler';
import { GetExpedienteByIdHandler } from '../../application/queries/get-expediente-by-id/get-expediente-by-id.handler';
import { PostgresExpedienteRepository } from '../postgres/expediente.repository.postgres';
import { ExpedientesController } from './expedientes.controller';

@Module({
  controllers: [ExpedientesController],
  providers: [
    PostgresExpedienteRepository,
    {
      provide: EXPEDIENTES_TOKENS.REPOSITORY,
      useExisting: PostgresExpedienteRepository,
    },
    OperationsOrAdminAuthorizer,
    CreateExpedienteAuthorizer,
    CreateExpedienteHandler,
    AttachHouseBlHandler,
    RegisterSeniatRequestHandler,
    RegisterBatchSeniatRequestHandler,
    UpdateExpedienteModalityHandler,
    ListExpedientesHandler,
    ListConsolidatedRequestsHandler,
    ListConsolidatedContainersHandler,
    GetExpedienteByIdHandler,
  ],
  exports: [EXPEDIENTES_TOKENS.REPOSITORY],
})
export class ExpedientesModule {}
