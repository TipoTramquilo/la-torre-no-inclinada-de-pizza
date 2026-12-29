import {
  Controller,
  Get,
  HttpCode,
  Inject,
  Patch,
  Post,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { APPLICATION_CORE_TOKENS } from '@core/application/dependency-tokens/core.tokens';
import type { CommandBusPort } from '@core/application/cqrs/command-bus.port';
import type { QueryBusPort } from '@core/application/cqrs/query-bus.port';
import { ZodBody, ZodParam, ZodQuery } from '@core/infrastructure/pipes/zod-validation.pipe';
import { RequestContext } from '@core/infrastructure/context/request-context';
import { Either } from '@core/types';
import { AppErrorFactory, createApplicationContext } from '@core/errors';
import type { ErrorData } from '@core/errors';
import { APPLICATION_ERROR_MESSAGES } from '@core/errors/contracts/application/application-error-messages';
import { AuthGuard } from '../../../auth/infrastructure/nest-js/auth.guard';
import { IdempotencyInterceptor } from '../../../idempotency/infrastructure/nest-js/idempotency.interceptor';
import { CreateExpedienteCommand } from '../../application/commands/create-expediente/create-expediente.command';
import { AttachHouseBlCommand } from '../../application/commands/attach-house-bl/attach-house-bl.command';
import { RegisterSeniatRequestCommand } from '../../application/commands/register-seniat-request/register-seniat-request.command';
import { RegisterBatchSeniatRequestCommand } from '../../application/commands/register-batch-seniat-request/register-batch-seniat-request.command';
import type { RegisterBatchSeniatRequestResponse } from '../../application/commands/register-batch-seniat-request/register-batch-seniat-request.handler';
import { UpdateExpedienteModalityCommand } from '../../application/commands/update-expediente-modality/update-expediente-modality.command';
import { ListExpedientesQuery } from '../../application/queries/list-expedientes/list-expedientes.query';
import { ListConsolidatedRequestsQuery } from '../../application/queries/list-consolidated-requests/list-consolidated-requests.query';
import { ListConsolidatedContainersQuery } from '../../application/queries/list-consolidated-containers/list-consolidated-containers.query';
import { GetExpedienteByIdQuery } from '../../application/queries/get-expediente-by-id/get-expediente-by-id.query';
import { z } from 'zod';
import {
  ENTRY_MODALITIES,
  type ConsolidatedContainerItemContract,
  type ConsolidatedRequestGroupContract,
  type EntryModality,
} from '@almacen/contracts';
import type {
  AttachHouseBlResponse,
  CreateExpedienteResponse,
  RegisterSeniatRequestResponse,
} from '../../application/dtos/commands/expediente.response.dto';
import type {
  ExpedienteDetailReadModel,
  ExpedientesPageReadModel,
} from '../../application/dtos/queries/expediente.read-model.dto';
import {
  CreateExpedienteRequestSchema,
  type CreateExpedienteRequestDTO,
} from '../dtos/create-expediente-request.dto';
import {
  AttachHouseBlRequestSchema,
  type AttachHouseBlRequestDTO,
} from '../dtos/attach-house-bl-request.dto';
import {
  RegisterSeniatRequestSchema,
  type RegisterSeniatRequestDTO,
} from '../dtos/register-seniat-request.dto';
import {
  GetConsolidatedContainersSchema,
  GetExpedientesSchema,
  type GetConsolidatedContainersDTO,
  type GetExpedientesDTO,
} from '../dtos/get-expedientes.dto';
import { ExpedienteParamsSchema, type ExpedienteParamsDTO } from '../dtos/expediente.params.dto';

@Controller('expedientes')
@UseGuards(AuthGuard)
export class ExpedientesController {
  public constructor(
    @Inject(APPLICATION_CORE_TOKENS.BUS.COMMAND)
    private readonly commandBus: CommandBusPort,
    @Inject(APPLICATION_CORE_TOKENS.BUS.QUERY)
    private readonly queryBus: QueryBusPort,
  ) {}

  @Get()
  public list(
    @ZodQuery(GetExpedientesSchema) query: GetExpedientesDTO,
  ): Promise<Either<ErrorData, ExpedientesPageReadModel>> {
    return this.queryBus.execute<ListExpedientesQuery, ExpedientesPageReadModel>(
      new ListExpedientesQuery({
        warehouseId: query.warehouseId,
        status: query.status,
        sortOrder: query.sortOrder,
        search: query.search,
        cursor: query.cursor,
        limit: query.limit,
      }),
    );
  }

  @Get('consolidated-requests')
  public listConsolidated(
    @ZodQuery(GetExpedientesSchema) query: GetExpedientesDTO,
  ): Promise<Either<ErrorData, ConsolidatedRequestGroupContract[]>> {
    return this.queryBus.execute<ListConsolidatedRequestsQuery, ConsolidatedRequestGroupContract[]>(
      new ListConsolidatedRequestsQuery(query.warehouseId),
    );
  }

  @Get('consolidated-requests/containers')
  public listConsolidatedContainers(
    @ZodQuery(GetConsolidatedContainersSchema) query: GetConsolidatedContainersDTO,
  ): Promise<Either<ErrorData, ConsolidatedContainerItemContract[]>> {
    return this.queryBus.execute<
      ListConsolidatedContainersQuery,
      ConsolidatedContainerItemContract[]
    >(
      new ListConsolidatedContainersQuery({
        warehouseId: query.warehouseId,
        vesselName: query.vesselName,
        voyageNumber: query.voyageNumber,
      }),
    );
  }

  @Get(':expedienteId')
  public getById(
    @ZodParam(ExpedienteParamsSchema) params: ExpedienteParamsDTO,
  ): Promise<Either<ErrorData, ExpedienteDetailReadModel>> {
    return this.queryBus.execute<GetExpedienteByIdQuery, ExpedienteDetailReadModel>(
      new GetExpedienteByIdQuery(params.expedienteId),
    );
  }

  @Post()
  @HttpCode(201)
  @UseInterceptors(IdempotencyInterceptor)
  public create(
    @ZodBody(CreateExpedienteRequestSchema) body: CreateExpedienteRequestDTO,
  ): Promise<Either<ErrorData, CreateExpedienteResponse>> {
    const actor = RequestContext.get()?.actor;
    const warehouseId = body.warehouseId ?? actor?.warehouseId;

    if (!warehouseId) {
      return Promise.resolve(
        Either.left(
          AppErrorFactory.validation(
            createApplicationContext('createExpediente', {
              resourceType: 'Expediente',
              actorId: actor?.id,
            }),
            { warehouseId: APPLICATION_ERROR_MESSAGES.EXPEDIENTE_WAREHOUSE_REQUIRED },
          ),
        ),
      );
    }

    const isCustomsAgent = actor?.role === 'CUSTOMS_AGENT';
    const customsAgentId = isCustomsAgent ? actor.id : null;
    const entryModality = isCustomsAgent ? null : (body.entryModality ?? null);

    return this.commandBus.execute<CreateExpedienteCommand, CreateExpedienteResponse>(
      new CreateExpedienteCommand({
        warehouseId,
        masterBl: body.masterBl,
        vesselName: body.vesselName,
        voyageNumber: body.voyageNumber,
        shippingLine: body.shippingLine,
        entryModality,
        cargoType: body.cargoType,
        customsAgentId,
        consigneeName: body.consigneeName,
      }),
    );
  }

  @Post(':expedienteId/house-bls')
  @HttpCode(201)
  public attachHouseBl(
    @ZodParam(ExpedienteParamsSchema) params: ExpedienteParamsDTO,
    @ZodBody(AttachHouseBlRequestSchema) body: AttachHouseBlRequestDTO,
  ): Promise<Either<ErrorData, AttachHouseBlResponse>> {
    return this.commandBus.execute<AttachHouseBlCommand, AttachHouseBlResponse>(
      new AttachHouseBlCommand({
        expedienteId: params.expedienteId,
        houseBlNumber: body.houseBlNumber,
        consigneeName: body.consigneeName,
        description: body.description ?? null,
      }),
    );
  }

  @Patch('consolidated-requests/seniat-request')
  @HttpCode(200)
  public registerBatchSeniatRequest(
    @ZodBody(
      z.strictObject({
        warehouseId: z.uuid().optional(),
        vesselName: z.string().trim().min(2).max(120),
        voyageNumber: z.string().trim().min(1).max(40),
        seniatRequestNumber: z
          .string()
          .trim()
          .min(3, 'El número de trámite SENIAT es obligatorio.')
          .max(64),
      }),
    )
    body: {
      warehouseId?: string;
      vesselName: string;
      voyageNumber: string;
      seniatRequestNumber: string;
    },
  ): Promise<Either<ErrorData, RegisterBatchSeniatRequestResponse>> {
    return this.commandBus.execute<
      RegisterBatchSeniatRequestCommand,
      RegisterBatchSeniatRequestResponse
    >(
      new RegisterBatchSeniatRequestCommand({
        warehouseId: body.warehouseId,
        vesselName: body.vesselName,
        voyageNumber: body.voyageNumber,
        seniatRequestNumber: body.seniatRequestNumber,
      }),
    );
  }

  @Patch(':expedienteId/seniat-request')
  @HttpCode(200)
  public registerSeniatRequest(
    @ZodParam(ExpedienteParamsSchema) params: ExpedienteParamsDTO,
    @ZodBody(RegisterSeniatRequestSchema) body: RegisterSeniatRequestDTO,
  ): Promise<Either<ErrorData, RegisterSeniatRequestResponse>> {
    return this.commandBus.execute<RegisterSeniatRequestCommand, RegisterSeniatRequestResponse>(
      new RegisterSeniatRequestCommand({
        expedienteId: params.expedienteId,
        seniatRequestNumber: body.seniatRequestNumber,
      }),
    );
  }

  @Patch(':expedienteId/modality')
  @HttpCode(200)
  public updateModality(
    @ZodParam(ExpedienteParamsSchema) params: ExpedienteParamsDTO,
    @ZodBody(z.strictObject({ entryModality: z.enum(ENTRY_MODALITIES) }))
    body: { entryModality: EntryModality },
  ): Promise<Either<ErrorData, CreateExpedienteResponse>> {
    return this.commandBus.execute<UpdateExpedienteModalityCommand, CreateExpedienteResponse>(
      new UpdateExpedienteModalityCommand({
        expedienteId: params.expedienteId,
        entryModality: body.entryModality,
      }),
    );
  }
}
