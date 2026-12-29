import {
  Controller,
  Delete,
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
import { GeneratePreliquidationCommand } from '../../application/commands/generate-preliquidation/generate-preliquidation.command';
import { SettlePreliquidationCommand } from '../../application/commands/settle-preliquidation/settle-preliquidation.command';
import { CancelPreliquidationCommand } from '../../application/commands/cancel-preliquidation/cancel-preliquidation.command';
import { CreateTariffRateCommand } from '../../application/commands/create-tariff-rate/create-tariff-rate.command';
import { UpdateTariffRateCommand } from '../../application/commands/update-tariff-rate/update-tariff-rate.command';
import { DeleteTariffRateCommand } from '../../application/commands/delete-tariff-rate/delete-tariff-rate.command';
import { ListPreliquidationsQuery } from '../../application/queries/list-preliquidations/list-preliquidations.query';
import { ListTariffRatesQuery } from '../../application/queries/list-tariff-rates/list-tariff-rates.query';
import { GetProjectedBalanceQuery } from '../../application/queries/get-projected-balance/get-projected-balance.query';
import {
  TARIFF_RATE_KINDS,
  type PreliquidationsPageContract,
  type ProjectedBalanceContract,
  type TariffRateContract,
  type TariffRateKind,
} from '@almacen/contracts';
import { z } from 'zod';
import type {
  GeneratePreliquidationResponse,
  PreliquidationReadModel,
  SettlePreliquidationResponse,
} from '../../application/dtos/queries/preliquidation.read-model.dto';
import {
  GeneratePreliquidationRequestSchema,
  GetPreliquidationsSchema,
  PreliquidationParamsSchema,
  SettlePreliquidationRequestSchema,
  type GeneratePreliquidationRequestDTO,
  type GetPreliquidationsDTO,
  type PreliquidationParamsDTO,
  type SettlePreliquidationRequestDTO,
} from '../dtos/preliquidation-request.dto';

const ListTariffsQuerySchema = z.strictObject({
  warehouseId: z.uuid().optional(),
  includeInactive: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((v) => v === true || v === 'true')
    .optional(),
});

const TariffParamsSchema = z.strictObject({
  tariffId: z.uuid(),
});

const UpdateTariffBodySchema = z.strictObject({
  name: z.string().trim().min(3).max(140).optional(),
  priceUsd: z.coerce.number().min(0).optional(),
  isActive: z.boolean().optional(),
});

@Controller('preliquidations')
@UseGuards(AuthGuard)
export class BillingProjectionController {
  public constructor(
    @Inject(APPLICATION_CORE_TOKENS.BUS.COMMAND)
    private readonly commandBus: CommandBusPort,
    @Inject(APPLICATION_CORE_TOKENS.BUS.QUERY)
    private readonly queryBus: QueryBusPort,
  ) {}

  @Get()
  public list(
    @ZodQuery(GetPreliquidationsSchema) query: GetPreliquidationsDTO,
  ): Promise<Either<ErrorData, PreliquidationsPageContract>> {
    return this.queryBus.execute<ListPreliquidationsQuery, PreliquidationsPageContract>(
      new ListPreliquidationsQuery({
        warehouseId: query.warehouseId,
        status: query.status,
        sortOrder: query.sortOrder,
        search: query.search,
        cursor: query.cursor,
        limit: query.limit,
      }),
    );
  }

  @Get('tariffs')
  public listTariffs(
    @ZodQuery(ListTariffsQuerySchema) query: { warehouseId?: string; includeInactive?: boolean },
  ): Promise<Either<ErrorData, TariffRateContract[]>> {
    return this.queryBus.execute<ListTariffRatesQuery, TariffRateContract[]>(
      new ListTariffRatesQuery(query.warehouseId, query.includeInactive ?? false),
    );
  }

  @Post('tariffs')
  @HttpCode(201)
  public createTariff(
    @ZodBody(
      z.strictObject({
        warehouseId: z.uuid().optional(),
        code: z.string().trim().min(2).max(32),
        name: z.string().trim().min(3).max(140),
        kind: z.enum(TARIFF_RATE_KINDS).default('OTHER'),
        priceUsd: z.coerce.number().min(0),
      }),
    )
    body: {
      warehouseId?: string;
      code: string;
      name: string;
      kind?: TariffRateKind;
      priceUsd: number;
    },
  ): Promise<Either<ErrorData, TariffRateContract>> {
    const actor = RequestContext.get()?.actor;
    const warehouseId = body.warehouseId ?? actor?.warehouseId;
    if (!warehouseId) {
      return Promise.resolve(
        Either.left(
          AppErrorFactory.validation(
            createApplicationContext('createTariffRate', {
              resourceType: 'TariffRate',
              actorId: actor?.id,
            }),
            { warehouseId: APPLICATION_ERROR_MESSAGES.EXPEDIENTE_WAREHOUSE_REQUIRED },
          ),
        ),
      );
    }

    return this.commandBus.execute<CreateTariffRateCommand, TariffRateContract>(
      new CreateTariffRateCommand({
        warehouseId,
        code: body.code,
        name: body.name,
        kind: body.kind,
        priceUsd: body.priceUsd,
      }),
    );
  }

  /** Modificar precio o activar/desactivar tarifa en tarifario (RF-26) */
  @Patch('tariffs/:tariffId')
  @HttpCode(200)
  public updateTariff(
    @ZodParam(TariffParamsSchema) params: { tariffId: string },
    @ZodBody(UpdateTariffBodySchema)
    body: { name?: string; priceUsd?: number; isActive?: boolean },
  ): Promise<Either<ErrorData, TariffRateContract>> {
    return this.commandBus.execute<UpdateTariffRateCommand, TariffRateContract>(
      new UpdateTariffRateCommand({
        id: params.tariffId,
        name: body.name,
        priceUsd: body.priceUsd,
        isActive: body.isActive,
      }),
    );
  }

  /** Eliminar (soft-delete) tarifa del tarifario (RF-26 / ISO 9001) */
  @Delete('tariffs/:tariffId')
  @HttpCode(204)
  public deleteTariff(
    @ZodParam(TariffParamsSchema) params: { tariffId: string },
  ): Promise<Either<ErrorData, void>> {
    return this.commandBus.execute<DeleteTariffRateCommand, void>(
      new DeleteTariffRateCommand(params.tariffId),
    );
  }

  @Get('projected-balance')
  public projectedBalance(
    @ZodQuery(GetPreliquidationsSchema) query: GetPreliquidationsDTO,
  ): Promise<Either<ErrorData, ProjectedBalanceContract>> {
    return this.queryBus.execute<GetProjectedBalanceQuery, ProjectedBalanceContract>(
      new GetProjectedBalanceQuery(query.warehouseId),
    );
  }

  @Post()
  @HttpCode(201)
  @UseInterceptors(IdempotencyInterceptor)
  public generate(
    @ZodBody(GeneratePreliquidationRequestSchema) body: GeneratePreliquidationRequestDTO,
  ): Promise<Either<ErrorData, GeneratePreliquidationResponse>> {
    const actor = RequestContext.get()?.actor;
    const warehouseId = body.warehouseId ?? actor?.warehouseId;
    if (!warehouseId) {
      return Promise.resolve(
        Either.left(
          AppErrorFactory.validation(
            createApplicationContext('generatePreliquidation', {
              resourceType: 'Preliquidation',
              actorId: actor?.id,
            }),
            { warehouseId: APPLICATION_ERROR_MESSAGES.EXPEDIENTE_WAREHOUSE_REQUIRED },
          ),
        ),
      );
    }

    return this.commandBus.execute<GeneratePreliquidationCommand, GeneratePreliquidationResponse>(
      new GeneratePreliquidationCommand({
        warehouseId,
        containerId: body.containerId,
        storageUsd: body.storageUsd,
        extraStorageUsd: body.extraStorageUsd,
        servicesUsd: body.servicesUsd,
        discountUsd: body.discountUsd,
      }),
    );
  }

  @Post(':preliquidationId/settle')
  @HttpCode(200)
  @UseInterceptors(IdempotencyInterceptor)
  public settle(
    @ZodParam(PreliquidationParamsSchema) params: PreliquidationParamsDTO,
    @ZodBody(SettlePreliquidationRequestSchema) body: SettlePreliquidationRequestDTO,
  ): Promise<Either<ErrorData, SettlePreliquidationResponse>> {
    return this.commandBus.execute<SettlePreliquidationCommand, SettlePreliquidationResponse>(
      new SettlePreliquidationCommand({
        preliquidationId: params.preliquidationId,
        paymentReference: body.paymentReference,
      }),
    );
  }

  /** Anulación auditada de preliquidación no saldada (RF-26) */
  @Patch(':preliquidationId/cancel')
  @HttpCode(200)
  public cancel(
    @ZodParam(PreliquidationParamsSchema) params: PreliquidationParamsDTO,
    @ZodBody(
      z.strictObject({
        reason: z.string().trim().min(3, 'El motivo de anulación es obligatorio.').max(240),
      }),
    )
    body: { reason: string },
  ): Promise<Either<ErrorData, PreliquidationReadModel>> {
    return this.commandBus.execute<CancelPreliquidationCommand, PreliquidationReadModel>(
      new CancelPreliquidationCommand({
        preliquidationId: params.preliquidationId,
        reason: body.reason,
      }),
    );
  }
}
