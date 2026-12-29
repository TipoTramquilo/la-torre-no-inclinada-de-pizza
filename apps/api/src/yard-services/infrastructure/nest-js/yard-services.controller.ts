import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Patch,
  Post,
  Put,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { z } from 'zod';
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
import { SyncServiceSheetCommand } from '../../application/commands/sync-service-sheet/sync-service-sheet.command';
import { SignServiceSheetCommand } from '../../application/commands/sign-service-sheet/sign-service-sheet.command';
import { CreateSealingActCommand } from '../../application/commands/create-sealing-act/create-sealing-act.command';
import { CreateYardServiceCatalogItemCommand } from '../../application/commands/create-catalog-item/create-catalog-item.command';
import { UpdateYardServiceCatalogItemCommand } from '../../application/commands/update-catalog-item/update-catalog-item.command';
import { DeleteYardServiceCatalogItemCommand } from '../../application/commands/delete-catalog-item/delete-catalog-item.command';
import { ListServiceSheetsQuery } from '../../application/queries/list-service-sheets/list-service-sheets.query';
import { ListSealingActsQuery } from '../../application/queries/list-sealing-acts/list-sealing-acts.query';
import { ListYardServiceCatalogQuery } from '../../application/queries/list-catalog/list-catalog.query';
import type {
  SealingActContract,
  ServiceSheetsPageContract,
  YardServiceCatalogItemContract,
} from '@almacen/contracts';
import type {
  CreateSealingActResponse,
  CreateServiceSheetResponse,
  SignServiceSheetResponse,
} from '../../application/dtos/queries/service-sheet.read-model.dto';
import {
  CreateSealingActRequestSchema,
  CreateServiceSheetRequestSchema,
  CreateYardServiceCatalogItemRequestSchema,
  GetServiceSheetsSchema,
  GetYardServiceCatalogSchema,
  ServiceSheetParamsSchema,
  SignServiceSheetRequestSchema,
  UpdateYardServiceCatalogItemRequestSchema,
  YardServiceCatalogParamsSchema,
  type CreateSealingActRequestDTO,
  type CreateServiceSheetRequestDTO,
  type CreateYardServiceCatalogItemRequestDTO,
  type GetServiceSheetsDTO,
  type GetYardServiceCatalogDTO,
  type ServiceSheetParamsDTO,
  type SignServiceSheetRequestDTO,
  type UpdateYardServiceCatalogItemRequestDTO,
  type YardServiceCatalogParamsDTO,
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

  @Get('catalog')
  public listCatalog(
    @ZodQuery(GetYardServiceCatalogSchema) query: GetYardServiceCatalogDTO,
  ): Promise<Either<ErrorData, YardServiceCatalogItemContract[]>> {
    return this.queryBus.execute<ListYardServiceCatalogQuery, YardServiceCatalogItemContract[]>(
      new ListYardServiceCatalogQuery(query.warehouseId, query.includeInactive ?? false),
    );
  }

  /** Crear servicio privado/operativo en catálogo (RF-22: propios y terceros) */
  @Post('catalog')
  @HttpCode(201)
  public createCatalogItem(
    @ZodBody(CreateYardServiceCatalogItemRequestSchema)
    body: CreateYardServiceCatalogItemRequestDTO,
  ): Promise<Either<ErrorData, YardServiceCatalogItemContract>> {
    const actor = RequestContext.get()?.actor;
    const warehouseId = body.warehouseId ?? actor?.warehouseId;
    if (!warehouseId) {
      return Promise.resolve(
        Either.left(
          AppErrorFactory.validation(
            createApplicationContext('createYardServiceCatalogItem', {
              resourceType: 'YardServiceCatalog',
              actorId: actor?.id,
            }),
            { warehouseId: APPLICATION_ERROR_MESSAGES.EXPEDIENTE_WAREHOUSE_REQUIRED },
          ),
        ),
      );
    }

    return this.commandBus.execute<
      CreateYardServiceCatalogItemCommand,
      YardServiceCatalogItemContract
    >(
      new CreateYardServiceCatalogItemCommand({
        warehouseId,
        code: body.code,
        name: body.name,
        providerType: body.providerType,
        defaultProviderName: body.defaultProviderName,
        priceUsd: body.priceUsd,
      }),
    );
  }

  /** Modificar o activar/desactivar servicio en catálogo (RF-22) */
  @Patch('catalog/:serviceId')
  @HttpCode(200)
  public updateCatalogItem(
    @ZodParam(YardServiceCatalogParamsSchema) params: YardServiceCatalogParamsDTO,
    @ZodBody(UpdateYardServiceCatalogItemRequestSchema)
    body: UpdateYardServiceCatalogItemRequestDTO,
  ): Promise<Either<ErrorData, YardServiceCatalogItemContract>> {
    return this.commandBus.execute<
      UpdateYardServiceCatalogItemCommand,
      YardServiceCatalogItemContract
    >(
      new UpdateYardServiceCatalogItemCommand({
        id: params.serviceId,
        code: body.code,
        name: body.name,
        providerType: body.providerType,
        defaultProviderName: body.defaultProviderName,
        priceUsd: body.priceUsd,
        isActive: body.isActive,
      }),
    );
  }

  /** Eliminar (soft-delete) servicio del catálogo (RF-22 / ISO 9001) */
  @Delete('catalog/:serviceId')
  @HttpCode(204)
  public deleteCatalogItem(
    @ZodParam(YardServiceCatalogParamsSchema) params: YardServiceCatalogParamsDTO,
  ): Promise<Either<ErrorData, void>> {
    return this.commandBus.execute<DeleteYardServiceCatalogItemCommand, void>(
      new DeleteYardServiceCatalogItemCommand(params.serviceId),
    );
  }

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
        catalogServiceId: body.catalogServiceId,
        quantity: body.quantity,
      }),
    );
  }

  @Put('sheets/sync')
  @HttpCode(200)
  public syncSheet(
    @ZodBody(
      z.strictObject({
        warehouseId: z.uuid().optional(),
        containerId: z.uuid(),
        catalogServiceIds: z.array(z.uuid()).max(50),
      }),
    )
    body: { warehouseId?: string; containerId: string; catalogServiceIds: string[] },
  ): Promise<Either<ErrorData, CreateServiceSheetResponse | null>> {
    const actor = RequestContext.get()?.actor;
    const warehouseId = body.warehouseId ?? actor?.warehouseId;
    if (!warehouseId) {
      return Promise.resolve(
        Either.left(
          AppErrorFactory.validation(
            createApplicationContext('syncServiceSheet', {
              resourceType: 'ServiceSheet',
              actorId: actor?.id,
            }),
            { warehouseId: APPLICATION_ERROR_MESSAGES.EXPEDIENTE_WAREHOUSE_REQUIRED },
          ),
        ),
      );
    }

    return this.commandBus.execute<SyncServiceSheetCommand, CreateServiceSheetResponse | null>(
      new SyncServiceSheetCommand({
        warehouseId,
        containerId: body.containerId,
        catalogServiceIds: body.catalogServiceIds,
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

  @Get('sealing-acts')
  public listSealingActs(
    @ZodQuery(z.strictObject({ warehouseId: z.uuid().optional() }))
    query: { warehouseId?: string },
  ): Promise<Either<ErrorData, SealingActContract[]>> {
    return this.queryBus.execute<ListSealingActsQuery, SealingActContract[]>(
      new ListSealingActsQuery(query.warehouseId),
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
