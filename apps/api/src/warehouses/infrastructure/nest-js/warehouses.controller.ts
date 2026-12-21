import { Controller, Get, HttpCode, Inject, Post, UseGuards } from '@nestjs/common';
import { APPLICATION_CORE_TOKENS } from '@core/application/dependency-tokens/core.tokens';
import type { CommandBusPort } from '@core/application/cqrs/command-bus.port';
import type { QueryBusPort } from '@core/application/cqrs/query-bus.port';
import { ZodBody } from '@core/infrastructure/pipes/zod-validation.pipe';
import type { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import { AuthGuard } from '../../../auth/infrastructure/nest-js/auth.guard';
import { CreateWarehouseCommand } from '../../application/commands/create-warehouse/create-warehouse.command';
import { ListWarehousesQuery } from '../../application/queries/list-warehouses/list-warehouses.query';
import type { CreateWarehouseResponse } from '../../application/dtos/commands/create-warehouse.response.dto';
import type { WarehouseReadModel } from '../../application/dtos/queries/warehouse.read-model.dto';
import {
  CreateWarehouseRequestSchema,
  type CreateWarehouseRequestDTO,
} from '../dtos/create-warehouse-request.dto';

@Controller('warehouses')
@UseGuards(AuthGuard)
export class WarehousesController {
  public constructor(
    @Inject(APPLICATION_CORE_TOKENS.BUS.COMMAND)
    private readonly commandBus: CommandBusPort,
    @Inject(APPLICATION_CORE_TOKENS.BUS.QUERY)
    private readonly queryBus: QueryBusPort,
  ) {}

  @Get()
  public list(): Promise<Either<ErrorData, WarehouseReadModel[]>> {
    return this.queryBus.execute<ListWarehousesQuery, WarehouseReadModel[]>(
      new ListWarehousesQuery(),
    );
  }

  @Post()
  @HttpCode(201)
  public create(
    @ZodBody(CreateWarehouseRequestSchema) body: CreateWarehouseRequestDTO,
  ): Promise<Either<ErrorData, CreateWarehouseResponse>> {
    return this.commandBus.execute<CreateWarehouseCommand, CreateWarehouseResponse>(
      new CreateWarehouseCommand({ code: body.code, name: body.name }),
    );
  }
}
