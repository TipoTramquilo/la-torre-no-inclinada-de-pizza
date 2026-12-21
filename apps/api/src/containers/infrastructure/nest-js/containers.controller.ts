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
import { RegisterContainerCommand } from '../../application/commands/register-container/register-container.command';
import { ReceiveContainerInYardCommand } from '../../application/commands/receive-container-in-yard/receive-container-in-yard.command';
import { ConfirmBolipuertosPaymentCommand } from '../../application/commands/confirm-bolipuertos-payment/confirm-bolipuertos-payment.command';
import { RegisterSiduneaRelocationCommand } from '../../application/commands/register-sidunea-relocation/register-sidunea-relocation.command';
import { IssueExitPassCommand } from '../../application/commands/issue-exit-pass/issue-exit-pass.command';
import { WithdrawContainerCommand } from '../../application/commands/withdraw-container/withdraw-container.command';
import { CancelContainerCommand } from '../../application/commands/cancel-container/cancel-container.command';
import { ReassignContainerCommand } from '../../application/commands/reassign-container/reassign-container.command';
import { ListContainersQuery } from '../../application/queries/list-containers/list-containers.query';
import { GetContainerAccruedChargesQuery } from '../../application/queries/get-container-accrued-charges/get-container-accrued-charges.query';
import { z } from 'zod';
import type { ContainerAccruedChargesContract, ContainersPageContract } from '@almacen/contracts';
import type {
  ContainerReadModel,
  IssueExitPassResponse,
  ReceiveContainerInYardResponse,
  RegisterContainerResponse,
  RegisterSiduneaRelocationResponse,
} from '../../application/dtos/queries/container.read-model.dto';
import {
  RegisterContainerRequestSchema,
  type RegisterContainerRequestDTO,
} from '../dtos/register-container-request.dto';
import {
  ReceiveContainerRequestSchema,
  type ReceiveContainerRequestDTO,
} from '../dtos/receive-container-request.dto';
import {
  SiduneaRelocationRequestSchema,
  type SiduneaRelocationRequestDTO,
} from '../dtos/sidunea-relocation-request.dto';
import {
  IssueExitPassRequestSchema,
  type IssueExitPassRequestDTO,
} from '../dtos/issue-exit-pass-request.dto';
import { GetContainersSchema, type GetContainersDTO } from '../dtos/get-containers.dto';
import { ContainerParamsSchema, type ContainerParamsDTO } from '../dtos/container.params.dto';

@Controller('containers')
@UseGuards(AuthGuard)
export class ContainersController {
  public constructor(
    @Inject(APPLICATION_CORE_TOKENS.BUS.COMMAND)
    private readonly commandBus: CommandBusPort,
    @Inject(APPLICATION_CORE_TOKENS.BUS.QUERY)
    private readonly queryBus: QueryBusPort,
  ) {}

  @Get()
  public list(
    @ZodQuery(GetContainersSchema) query: GetContainersDTO,
  ): Promise<Either<ErrorData, ContainersPageContract>> {
    return this.queryBus.execute<ListContainersQuery, ContainersPageContract>(
      new ListContainersQuery({
        warehouseId: query.warehouseId,
        expedienteId: query.expedienteId,
        status: query.status,
        customsChannel: query.customsChannel,
        sortOrder: query.sortOrder,
        search: query.search,
        cursor: query.cursor,
        limit: query.limit,
      }),
    );
  }

  /** Consulta de cargos acumulados previo al retiro (RF-07) */
  @Get(':containerId/accrued-charges')
  public getAccruedCharges(
    @ZodParam(ContainerParamsSchema) params: ContainerParamsDTO,
  ): Promise<Either<ErrorData, ContainerAccruedChargesContract>> {
    return this.queryBus.execute<GetContainerAccruedChargesQuery, ContainerAccruedChargesContract>(
      new GetContainerAccruedChargesQuery(params.containerId),
    );
  }

  @Post()
  @HttpCode(201)
  public register(
    @ZodBody(RegisterContainerRequestSchema) body: RegisterContainerRequestDTO,
  ): Promise<Either<ErrorData, RegisterContainerResponse>> {
    const actor = RequestContext.get()?.actor;
    const warehouseId = body.warehouseId ?? actor?.warehouseId;

    if (!warehouseId) {
      return Promise.resolve(
        Either.left(
          AppErrorFactory.validation(
            createApplicationContext('registerContainer', {
              resourceType: 'Container',
              actorId: actor?.id,
            }),
            { warehouseId: APPLICATION_ERROR_MESSAGES.EXPEDIENTE_WAREHOUSE_REQUIRED },
          ),
        ),
      );
    }

    return this.commandBus.execute<RegisterContainerCommand, RegisterContainerResponse>(
      new RegisterContainerCommand({
        warehouseId,
        expedienteId: body.expedienteId,
        siglas: body.siglas,
        merchandiseType: body.merchandiseType,
        expectedSealCode: body.expectedSealCode,
      }),
    );
  }

  /** Recepción en patio (tablets RNF-02): soporta Idempotency-Key */
  @Post(':containerId/receive')
  @HttpCode(200)
  @UseInterceptors(IdempotencyInterceptor)
  public receiveInYard(
    @ZodParam(ContainerParamsSchema) params: ContainerParamsDTO,
    @ZodBody(ReceiveContainerRequestSchema) body: ReceiveContainerRequestDTO,
  ): Promise<Either<ErrorData, ReceiveContainerInYardResponse>> {
    return this.commandBus.execute<ReceiveContainerInYardCommand, ReceiveContainerInYardResponse>(
      new ReceiveContainerInYardCommand({
        containerId: params.containerId,
        observedSiglas: body.observedSiglas,
        observedSealCode: body.observedSealCode,
        notes: body.notes ?? null,
      }),
    );
  }

  /** Confirmación de soporte de pago/gastos Bolipuertos previo al Acta de Recepción (RF-10) */
  @Patch(':containerId/bolipuertos-payment')
  @HttpCode(200)
  public confirmBolipuertosPayment(
    @ZodParam(ContainerParamsSchema) params: ContainerParamsDTO,
    @ZodBody(
      z.strictObject({
        paymentReference: z.string().trim().min(3, 'La referencia de pago es obligatoria.').max(80),
      }),
    )
    body: { paymentReference: string },
  ): Promise<Either<ErrorData, ContainerReadModel>> {
    return this.commandBus.execute<ConfirmBolipuertosPaymentCommand, ContainerReadModel>(
      new ConfirmBolipuertosPaymentCommand({
        containerId: params.containerId,
        paymentReference: body.paymentReference,
      }),
    );
  }

  @Patch(':containerId/sidunea-relocation')
  @HttpCode(200)
  public registerSiduneaRelocation(
    @ZodParam(ContainerParamsSchema) params: ContainerParamsDTO,
    @ZodBody(SiduneaRelocationRequestSchema) body: SiduneaRelocationRequestDTO,
  ): Promise<Either<ErrorData, RegisterSiduneaRelocationResponse>> {
    return this.commandBus.execute<
      RegisterSiduneaRelocationCommand,
      RegisterSiduneaRelocationResponse
    >(
      new RegisterSiduneaRelocationCommand({
        containerId: params.containerId,
        siduneaReference: body.siduneaReference,
      }),
    );
  }

  @Post(':containerId/exit-pass')
  @HttpCode(200)
  @UseInterceptors(IdempotencyInterceptor)
  public issueExitPass(
    @ZodParam(ContainerParamsSchema) params: ContainerParamsDTO,
    @ZodBody(IssueExitPassRequestSchema) body: IssueExitPassRequestDTO,
  ): Promise<Either<ErrorData, IssueExitPassResponse>> {
    return this.commandBus.execute<IssueExitPassCommand, IssueExitPassResponse>(
      new IssueExitPassCommand({
        containerId: params.containerId,
        planilla84Number: body.planilla84Number,
        siduneaExitPassNumber: body.siduneaExitPassNumber,
        exitPassNumber: body.exitPassNumber,
      }),
    );
  }

  /** Retiro definitivo del contenedor con Pase de Salida emitido (RF-15) */
  @Post(':containerId/withdraw')
  @HttpCode(200)
  @UseInterceptors(IdempotencyInterceptor)
  public withdraw(
    @ZodParam(ContainerParamsSchema) params: ContainerParamsDTO,
  ): Promise<Either<ErrorData, ContainerReadModel>> {
    return this.commandBus.execute<WithdrawContainerCommand, ContainerReadModel>(
      new WithdrawContainerCommand(params.containerId),
    );
  }

  @Patch(':containerId/reassign')
  @HttpCode(200)
  public reassign(
    @ZodParam(ContainerParamsSchema) params: ContainerParamsDTO,
    @ZodBody(z.strictObject({ targetExpedienteId: z.uuid() }))
    body: { targetExpedienteId: string },
  ): Promise<Either<ErrorData, ContainerReadModel>> {
    return this.commandBus.execute<ReassignContainerCommand, ContainerReadModel>(
      new ReassignContainerCommand({
        containerId: params.containerId,
        targetExpedienteId: body.targetExpedienteId,
      }),
    );
  }

  /** Anulación auditada de contenedor dentro del expediente (RF-04) */
  @Patch(':containerId/cancel')
  @HttpCode(200)
  public cancel(
    @ZodParam(ContainerParamsSchema) params: ContainerParamsDTO,
    @ZodBody(
      z.strictObject({
        reason: z.string().trim().min(3, 'El motivo de anulación es obligatorio.').max(240),
      }),
    )
    body: { reason: string },
  ): Promise<Either<ErrorData, ContainerReadModel>> {
    return this.commandBus.execute<CancelContainerCommand, ContainerReadModel>(
      new CancelContainerCommand({
        containerId: params.containerId,
        reason: body.reason,
      }),
    );
  }
}
