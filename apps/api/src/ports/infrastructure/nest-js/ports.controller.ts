import { Controller, Get, HttpCode, Inject, Patch, Post, UseGuards } from '@nestjs/common';
import { APPLICATION_CORE_TOKENS } from '@core/application/dependency-tokens/core.tokens';
import type { CommandBusPort } from '@core/application/cqrs/command-bus.port';
import type { QueryBusPort } from '@core/application/cqrs/query-bus.port';
import { ZodBody, ZodParam } from '@core/infrastructure/pipes/zod-validation.pipe';
import type { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type { PortContract } from '@almacen/contracts';
import { AuthGuard } from '../../../auth/infrastructure/nest-js/auth.guard';
import { CreatePortCommand } from '../../application/commands/create-port/create-port.command';
import { UpdatePortCommand } from '../../application/commands/update-port/update-port.command';
import { ListPortsQuery } from '../../application/queries/list-ports/list-ports.query';
import {
  CreatePortRequestSchema,
  PortIdParamsSchema,
  UpdatePortRequestSchema,
  type CreatePortRequestDTO,
  type PortIdParamsDTO,
  type UpdatePortRequestDTO,
} from '../dtos/port-request.dto';

@Controller('ports')
@UseGuards(AuthGuard)
export class PortsController {
  public constructor(
    @Inject(APPLICATION_CORE_TOKENS.BUS.COMMAND)
    private readonly commandBus: CommandBusPort,
    @Inject(APPLICATION_CORE_TOKENS.BUS.QUERY)
    private readonly queryBus: QueryBusPort,
  ) {}

  @Get()
  public list(): Promise<Either<ErrorData, PortContract[]>> {
    return this.queryBus.execute<ListPortsQuery, PortContract[]>(new ListPortsQuery());
  }

  @Post()
  @HttpCode(201)
  public create(
    @ZodBody(CreatePortRequestSchema) body: CreatePortRequestDTO,
  ): Promise<Either<ErrorData, PortContract>> {
    return this.commandBus.execute<CreatePortCommand, PortContract>(
      new CreatePortCommand({ code: body.code, name: body.name, city: body.city ?? null }),
    );
  }

  @Patch(':portId')
  public update(
    @ZodParam(PortIdParamsSchema) params: PortIdParamsDTO,
    @ZodBody(UpdatePortRequestSchema) body: UpdatePortRequestDTO,
  ): Promise<Either<ErrorData, PortContract>> {
    return this.commandBus.execute<UpdatePortCommand, PortContract>(
      new UpdatePortCommand({
        portId: params.portId,
        code: body.code,
        name: body.name,
        city: body.city,
        isActive: body.isActive,
      }),
    );
  }
}
