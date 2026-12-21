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
import { CreateHaulageCommand } from '../../application/commands/create-haulage/create-haulage.command';
import { AdvanceHaulageMilestoneCommand } from '../../application/commands/advance-haulage-milestone/advance-haulage-milestone.command';
import { ListHaulagesQuery } from '../../application/queries/list-haulages/list-haulages.query';
import { GetHaulageSettlementQuery } from '../../application/queries/get-haulage-settlement/get-haulage-settlement.query';
import type { HaulageSettlementSummaryContract, HaulagesPageContract } from '@almacen/contracts';
import type {
  AdvanceHaulageMilestoneResponse,
  CreateHaulageResponse,
} from '../../application/dtos/queries/haulage.read-model.dto';
import {
  AdvanceHaulageMilestoneRequestSchema,
  CreateHaulageRequestSchema,
  GetHaulagesSchema,
  GetHaulageSettlementSchema,
  HaulageParamsSchema,
  type AdvanceHaulageMilestoneRequestDTO,
  type CreateHaulageRequestDTO,
  type GetHaulagesDTO,
  type GetHaulageSettlementDTO,
  type HaulageParamsDTO,
} from '../dtos/haulage-request.dto';

@Controller('haulages')
@UseGuards(AuthGuard)
export class HaulagesController {
  public constructor(
    @Inject(APPLICATION_CORE_TOKENS.BUS.COMMAND)
    private readonly commandBus: CommandBusPort,
    @Inject(APPLICATION_CORE_TOKENS.BUS.QUERY)
    private readonly queryBus: QueryBusPort,
  ) {}

  @Get()
  public list(
    @ZodQuery(GetHaulagesSchema) query: GetHaulagesDTO,
  ): Promise<Either<ErrorData, HaulagesPageContract>> {
    return this.queryBus.execute<ListHaulagesQuery, HaulagesPageContract>(
      new ListHaulagesQuery({
        warehouseId: query.warehouseId,
        carrierType: query.carrierType,
        status: query.status,
        date: query.date,
        sortOrder: query.sortOrder,
        search: query.search,
        limit: query.limit,
        cursor: query.cursor,
      }),
    );
  }

  /** Liquidación de acarreos: choferes propios por acarreo y terceros por corte semanal (RF-19) */
  @Get('settlement')
  public settlement(
    @ZodQuery(GetHaulageSettlementSchema) query: GetHaulageSettlementDTO,
  ): Promise<Either<ErrorData, HaulageSettlementSummaryContract>> {
    return this.queryBus.execute<GetHaulageSettlementQuery, HaulageSettlementSummaryContract>(
      new GetHaulageSettlementQuery({
        warehouseId: query.warehouseId,
        fromDate: query.fromDate,
        toDate: query.toDate,
      }),
    );
  }

  @Post()
  @HttpCode(201)
  public create(
    @ZodBody(CreateHaulageRequestSchema) body: CreateHaulageRequestDTO,
  ): Promise<Either<ErrorData, CreateHaulageResponse>> {
    const actor = RequestContext.get()?.actor;
    const warehouseId = body.warehouseId ?? actor?.warehouseId;

    if (!warehouseId) {
      return Promise.resolve(
        Either.left(
          AppErrorFactory.validation(
            createApplicationContext('createHaulage', {
              resourceType: 'Haulage',
              actorId: actor?.id,
            }),
            { warehouseId: APPLICATION_ERROR_MESSAGES.EXPEDIENTE_WAREHOUSE_REQUIRED },
          ),
        ),
      );
    }

    return this.commandBus.execute<CreateHaulageCommand, CreateHaulageResponse>(
      new CreateHaulageCommand({
        warehouseId,
        containerId: body.containerId,
        carrierType: body.carrierType,
        carrierName: body.carrierName,
        truckPlate: body.truckPlate,
        driverName: body.driverName,
        origin: body.origin,
        scheduledAt: body.scheduledAt ? new Date(body.scheduledAt) : new Date(),
        agreedCostUsd: body.agreedCostUsd,
      }),
    );
  }

  /** Avance de hitos de acarreo (RF-17): soporta Idempotency-Key para tablets */
  @Patch(':haulageId/milestone')
  @HttpCode(200)
  @UseInterceptors(IdempotencyInterceptor)
  public advanceMilestone(
    @ZodParam(HaulageParamsSchema) params: HaulageParamsDTO,
    @ZodBody(AdvanceHaulageMilestoneRequestSchema) body: AdvanceHaulageMilestoneRequestDTO,
  ): Promise<Either<ErrorData, AdvanceHaulageMilestoneResponse>> {
    return this.commandBus.execute<AdvanceHaulageMilestoneCommand, AdvanceHaulageMilestoneResponse>(
      new AdvanceHaulageMilestoneCommand({
        haulageId: params.haulageId,
        milestone: body.milestone,
      }),
    );
  }
}
