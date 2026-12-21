import { Controller, Get, HttpCode, Inject, Patch, Post, UseGuards } from '@nestjs/common';
import { APPLICATION_CORE_TOKENS } from '@core/application/dependency-tokens/core.tokens';
import type { CommandBusPort } from '@core/application/cqrs/command-bus.port';
import type { QueryBusPort } from '@core/application/cqrs/query-bus.port';
import { ZodBody, ZodParam, ZodQuery } from '@core/infrastructure/pipes/zod-validation.pipe';
import { RequestContext } from '@core/infrastructure/context/request-context';
import { Either } from '@core/types';
import { AppErrorFactory, createApplicationContext } from '@core/errors';
import type { ErrorData } from '@core/errors';
import { APPLICATION_ERROR_MESSAGES } from '@core/errors/contracts/application/application-error-messages';
import type {
  AssignCustomsChannelResultContract,
  ImportPositioningFileResultContract,
  PositioningBatchContract,
  PositioningBatchDetailContract,
  PositioningBatchesPageContract,
} from '@almacen/contracts';
import { AuthGuard } from '../../../auth/infrastructure/nest-js/auth.guard';
import {
  ContainerParamsSchema,
  type ContainerParamsDTO,
} from '../../../containers/infrastructure/dtos/container.params.dto';
import { AssignCustomsChannelCommand } from '../../application/commands/assign-customs-channel/assign-customs-channel.command';
import { CreatePositioningBatchCommand } from '../../application/commands/create-positioning-batch/create-positioning-batch.command';
import { ImportPositioningFileCommand } from '../../application/commands/import-positioning-file/import-positioning-file.command';
import { ListPositioningBatchesQuery } from '../../application/queries/list-positioning-batches/list-positioning-batches.query';
import { GetPositioningBatchDetailQuery } from '../../application/queries/get-positioning-batch-detail/get-positioning-batch-detail.query';
import {
  AssignCustomsChannelRequestSchema,
  CreatePositioningBatchRequestSchema,
  GetPositioningBatchesSchema,
  ImportPositioningFileRequestSchema,
  PositioningBatchParamsSchema,
  type AssignCustomsChannelRequestDTO,
  type CreatePositioningBatchRequestDTO,
  type GetPositioningBatchesDTO,
  type ImportPositioningFileRequestDTO,
  type PositioningBatchParamsDTO,
} from '../dtos/customs-channel-request.dto';

@Controller('customs-channel')
@UseGuards(AuthGuard)
export class CustomsChannelController {
  public constructor(
    @Inject(APPLICATION_CORE_TOKENS.BUS.COMMAND)
    private readonly commandBus: CommandBusPort,
    @Inject(APPLICATION_CORE_TOKENS.BUS.QUERY)
    private readonly queryBus: QueryBusPort,
  ) {}

  @Patch('containers/:containerId')
  @HttpCode(200)
  public assignChannel(
    @ZodParam(ContainerParamsSchema) params: ContainerParamsDTO,
    @ZodBody(AssignCustomsChannelRequestSchema) body: AssignCustomsChannelRequestDTO,
  ): Promise<Either<ErrorData, AssignCustomsChannelResultContract>> {
    return this.commandBus.execute<AssignCustomsChannelCommand, AssignCustomsChannelResultContract>(
      new AssignCustomsChannelCommand({
        containerId: params.containerId,
        channel: body.channel,
      }),
    );
  }

  @Get('positioning')
  public listPositioningBatches(
    @ZodQuery(GetPositioningBatchesSchema) query: GetPositioningBatchesDTO,
  ): Promise<Either<ErrorData, PositioningBatchesPageContract>> {
    return this.queryBus.execute<ListPositioningBatchesQuery, PositioningBatchesPageContract>(
      new ListPositioningBatchesQuery({
        warehouseId: query.warehouseId,
        scheduledFor: query.scheduledFor,
        limit: query.limit,
        cursor: query.cursor,
      }),
    );
  }

  @Get('positioning/:batchId')
  public getPositioningBatchDetail(
    @ZodParam(PositioningBatchParamsSchema) params: PositioningBatchParamsDTO,
  ): Promise<Either<ErrorData, PositioningBatchDetailContract>> {
    return this.queryBus.execute<GetPositioningBatchDetailQuery, PositioningBatchDetailContract>(
      new GetPositioningBatchDetailQuery(params.batchId),
    );
  }

  @Post('positioning')
  @HttpCode(201)
  public createPositioningBatch(
    @ZodBody(CreatePositioningBatchRequestSchema) body: CreatePositioningBatchRequestDTO,
  ): Promise<Either<ErrorData, PositioningBatchContract>> {
    const actor = RequestContext.get()?.actor;
    const warehouseId = body.warehouseId ?? actor?.warehouseId;
    if (!warehouseId) {
      return Promise.resolve(
        Either.left(
          AppErrorFactory.validation(
            createApplicationContext('createPositioningBatch', {
              resourceType: 'Positioning',
              actorId: actor?.id,
            }),
            { warehouseId: APPLICATION_ERROR_MESSAGES.EXPEDIENTE_WAREHOUSE_REQUIRED },
          ),
        ),
      );
    }

    return this.commandBus.execute<CreatePositioningBatchCommand, PositioningBatchContract>(
      new CreatePositioningBatchCommand({
        warehouseId,
        scheduledFor: body.scheduledFor,
        sourceFileName: body.sourceFileName ?? null,
        siglasList: body.siglasList,
      }),
    );
  }

  /** Importación real de archivos Excel (.xlsx), PDF o CSV/TXT del SENIAT (RF-21) */
  @Post('positioning/import')
  @HttpCode(201)
  public importPositioningFile(
    @ZodBody(ImportPositioningFileRequestSchema) body: ImportPositioningFileRequestDTO,
  ): Promise<Either<ErrorData, ImportPositioningFileResultContract>> {
    const actor = RequestContext.get()?.actor;
    const warehouseId = body.warehouseId ?? actor?.warehouseId;
    if (!warehouseId) {
      return Promise.resolve(
        Either.left(
          AppErrorFactory.validation(
            createApplicationContext('importPositioningFile', {
              resourceType: 'Positioning',
              actorId: actor?.id,
            }),
            { warehouseId: APPLICATION_ERROR_MESSAGES.EXPEDIENTE_WAREHOUSE_REQUIRED },
          ),
        ),
      );
    }

    return this.commandBus.execute<
      ImportPositioningFileCommand,
      ImportPositioningFileResultContract
    >(
      new ImportPositioningFileCommand({
        warehouseId,
        scheduledFor: body.scheduledFor,
        fileName: body.fileName,
        contentBase64: body.contentBase64,
      }),
    );
  }
}
