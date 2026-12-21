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
import { CreateServiceSheetCommand } from '../../application/commands/create-service-sheet/create-service-sheet.command';
import { SignServiceSheetCommand } from '../../application/commands/sign-service-sheet/sign-service-sheet.command';
import { CreateSealingActCommand } from '../../application/commands/create-sealing-act/create-sealing-act.command';
import { ListServiceSheetsQuery } from '../../application/queries/list-service-sheets/list-service-sheets.query';
import type { ServiceSheetsPageContract } from '@almacen/contracts';
import type {
  CreateSealingActResponse,
  CreateServiceSheetResponse,
  SignServiceSheetResponse,
} from '../../application/dtos/queries/service-sheet.read-model.dto';
import {
  CreateSealingActRequestSchema,
  CreateServiceSheetRequestSchema,
  GetServiceSheetsSchema,
  ServiceSheetParamsSchema,
  SignServiceSheetRequestSchema,
  type CreateSealingActRequestDTO,
  type CreateServiceSheetRequestDTO,
  type GetServiceSheetsDTO,
  type ServiceSheetParamsDTO,
  type SignServiceSheetRequestDTO,
} from '../dtos/yard-services-request.dto';

@Controller('yard-services')
@UseGuards(AuthGuard)
export class YardServicesController {
  public constructor(
    @Inject(APPLICATION_CORE_TOKENS.BUS.COMMAND)
    private readonly commandBus: CommandBusPort,
    @Inject(APPLICATION_CORE_TOKENS.BUS.QUERY)
    private readonly queryBus: QueryBusPort,
  ) {}

  @Get('sheets')
  public listSheets(
    @ZodQuery(GetServiceSheetsSchema) query: GetServiceSheetsDTO,
  ): Promise<Either<ErrorData, ServiceSheetsPageContract>> {
    return this.queryBus.execute<ListServiceSheetsQuery, ServiceSheetsPageContract>(
      new ListServiceSheetsQuery({
        warehouseId: query.warehouseId,
        status: query.status,
        sortOrder: query.sortOrder,
        search: query.search,
        limit: query.limit,
        cursor: query.cursor,
      }),
    );
  }

  @Post('sheets')
  @HttpCode(201)
  @UseInterceptors(IdempotencyInterceptor)
  public createSheet(
    @ZodBody(CreateServiceSheetRequestSchema) body: CreateServiceSheetRequestDTO,
  ): Promise<Either<ErrorData, CreateServiceSheetResponse>> {
    const actor = RequestContext.get()?.actor;
    const warehouseId = body.warehouseId ?? actor?.warehouseId;
    if (!warehouseId) {
      return Promise.resolve(
        Either.left(
          AppErrorFactory.validation(
            createApplicationContext('createServiceSheet', {
              resourceType: 'ServiceSheet',
              actorId: actor?.id,
            }),
            { warehouseId: APPLICATION_ERROR_MESSAGES.EXPEDIENTE_WAREHOUSE_REQUIRED },
          ),
        ),
      );
    }

    return this.commandBus.execute<CreateServiceSheetCommand, CreateServiceSheetResponse>(
      new CreateServiceSheetCommand({
        warehouseId,
        containerId: body.containerId,
        serviceName: body.serviceName,
        providerType: body.providerType,
        providerName: body.providerName,
        quantity: body.quantity,
        unitPriceUsd: body.unitPriceUsd,
      }),
    );
  }

  @Patch('sheets/:sheetId/sign')
  @HttpCode(200)
  public signSheet(
    @ZodParam(ServiceSheetParamsSchema) params: ServiceSheetParamsDTO,
    @ZodBody(SignServiceSheetRequestSchema) body: SignServiceSheetRequestDTO,
  ): Promise<Either<ErrorData, SignServiceSheetResponse>> {
    return this.commandBus.execute<SignServiceSheetCommand, SignServiceSheetResponse>(
      new SignServiceSheetCommand({
        sheetId: params.sheetId,
        signatureRole: body.signatureRole,
      }),
    );
  }

  @Post('sealing-acts')
  @HttpCode(201)
  @UseInterceptors(IdempotencyInterceptor)
  public createSealingAct(
    @ZodBody(CreateSealingActRequestSchema) body: CreateSealingActRequestDTO,
  ): Promise<Either<ErrorData, CreateSealingActResponse>> {
    const actor = RequestContext.get()?.actor;
    const warehouseId = body.warehouseId ?? actor?.warehouseId;
    if (!warehouseId) {
      return Promise.resolve(
        Either.left(
          AppErrorFactory.validation(
            createApplicationContext('createSealingAct', {
              resourceType: 'SealingAct',
              actorId: actor?.id,
            }),
            { warehouseId: APPLICATION_ERROR_MESSAGES.EXPEDIENTE_WAREHOUSE_REQUIRED },
          ),
        ),
      );
    }

    return this.commandBus.execute<CreateSealingActCommand, CreateSealingActResponse>(
      new CreateSealingActCommand({
        warehouseId,
        containerId: body.containerId,
        previousSealCode: body.previousSealCode,
        newSealCode: body.newSealCode,
        reason: body.reason,
      }),
    );
  }
}
