import {
  Controller,
  Get,
  HttpCode,
  Inject,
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
import { CreateTariffRateCommand } from '../../application/commands/create-tariff-rate/create-tariff-rate.command';
import { ListPreliquidationsQuery } from '../../application/queries/list-preliquidations/list-preliquidations.query';
import { ListTariffRatesQuery } from '../../application/queries/list-tariff-rates/list-tariff-rates.query';
import { GetProjectedBalanceQuery } from '../../application/queries/get-projected-balance/get-projected-balance.query';
import type {
  PreliquidationsPageContract,
  ProjectedBalanceContract,
  TariffRateContract,
} from '@almacen/contracts';
import { z } from 'zod';
import type {
  GeneratePreliquidationResponse,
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
    @ZodQuery(GetPreliquidationsSchema) query: GetPreliquidationsDTO,
  ): Promise<Either<ErrorData, TariffRateContract[]>> {
    return this.queryBus.execute<ListTariffRatesQuery, TariffRateContract[]>(
      new ListTariffRatesQuery(query.warehouseId),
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
        priceUsd: z.coerce.number().min(0),
      }),
    )
    body: { warehouseId?: string; code: string; name: string; priceUsd: number },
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
        priceUsd: body.priceUsd,
      }),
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
        bolipuertosUsd: body.bolipuertosUsd,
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
}
