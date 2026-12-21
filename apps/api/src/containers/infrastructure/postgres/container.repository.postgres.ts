import { Inject, Injectable } from '@nestjs/common';
import { ShortTtlCache } from '@core/infrastructure/cache/short-ttl-cache';
import { Either } from '@core/types';
import { DatabaseType, ERROR_TOKENS } from '@core/errors';
import type { ErrorData, IDatabaseErrorContext, IInfrastructureErrorMapper } from '@core/errors';
import type { ContainerStatus, CustomsChannel } from '@almacen/contracts';
import { PostgresClient } from '../../../database/infrastructure/postgres/client/postgres.client';
import type {
  ContainerAccruedChargesData,
  ContainerRecord,
  ContainersPageRecord,
  CreateContainerRecord,
  IContainerRepository,
  ListContainersFilter,
  ReceiveContainerInput,
} from '../../application/ports/i-container-repository.interface';
import { CONTAINER_SQL } from './constants/container.postgres-constants';

interface ContainerRow {
  id: string;
  warehouse_id: string;
  expediente_id: string;
  siglas: string;
  merchandise_type: string;
  expected_seal_code: string;
  physical_seal_code: string | null;
  status: ContainerStatus;
  customs_channel: CustomsChannel | null;
  received_at: Date | null;
  bolipuertos_payment_ref: string | null;
  bolipuertos_paid_at: Date | null;
  over_free_days_alerted_at: Date | null;
  sidunea_relocated_at: Date | null;
  sidunea_reference: string | null;
  sidunea_exit_pass_number: string | null;
  planilla84_number: string | null;
  exit_pass_number: string | null;
  withdrawn_at: Date | null;
  cancelled_at: Date | null;
  cancellation_reason: string | null;
  has_discrepancy: boolean;
  created_at: Date;
  updated_at: Date;
}

function mapContainerRow(row: ContainerRow): ContainerRecord {
  return {
    id: row.id,
    warehouseId: row.warehouse_id,
    expedienteId: row.expediente_id,
    siglas: row.siglas,
    merchandiseType: row.merchandise_type,
    expectedSealCode: row.expected_seal_code,
    physicalSealCode: row.physical_seal_code,
    status: row.status,
    customsChannel: row.customs_channel,
    receivedAt: row.received_at ? new Date(row.received_at) : null,
    bolipuertosPaymentRef: row.bolipuertos_payment_ref,
    bolipuertosPaidAt: row.bolipuertos_paid_at ? new Date(row.bolipuertos_paid_at) : null,
    overFreeDaysAlertedAt: row.over_free_days_alerted_at
      ? new Date(row.over_free_days_alerted_at)
      : null,
    siduneaRelocatedAt: row.sidunea_relocated_at ? new Date(row.sidunea_relocated_at) : null,
    siduneaReference: row.sidunea_reference,
    siduneaExitPassNumber: row.sidunea_exit_pass_number,
    planilla84Number: row.planilla84_number,
    exitPassNumber: row.exit_pass_number,
    withdrawnAt: row.withdrawn_at ? new Date(row.withdrawn_at) : null,
    cancelledAt: row.cancelled_at ? new Date(row.cancelled_at) : null,
    cancellationReason: row.cancellation_reason,
    hasDiscrepancy: row.has_discrepancy,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

@Injectable()
export class PostgresContainerRepository implements IContainerRepository {
  private readonly summaryCache = new ShortTtlCache<{
    total: number;
    inYard: number;
    overFreeDays: number;
    withDiscrepancy: number;
  }>();

  public constructor(
    private readonly db: PostgresClient,
    @Inject(ERROR_TOKENS.MAPPERS.POSTGRES)
    private readonly pgErrorMapper: IInfrastructureErrorMapper<unknown, IDatabaseErrorContext>,
  ) {}

  public create(record: CreateContainerRecord): Promise<Either<ErrorData, ContainerRecord>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<ContainerRow>(CONTAINER_SQL.INSERT, [
          record.id,
          record.warehouseId,
          record.expedienteId,
          record.siglas,
          record.merchandiseType,
          record.expectedSealCode,
        ]);
        return mapContainerRow(res.rows[0]);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('create')),
    );
  }

  public findById(id: string): Promise<Either<ErrorData, ContainerRecord | undefined>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<ContainerRow>(CONTAINER_SQL.FIND_BY_ID, [id]);
        return res.rows[0] ? mapContainerRow(res.rows[0]) : undefined;
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('findById')),
    );
  }

  public findAll(filter: ListContainersFilter): Promise<Either<ErrorData, ContainersPageRecord>> {
    return Either.tryCatchAsync(
      async () => {
        const limit = Math.min(Math.max(filter.limit, 1), 100);
        const querySql =
          filter.sortOrder === 'asc' ? CONTAINER_SQL.FIND_ALL_ASC : CONTAINER_SQL.FIND_ALL_DESC;
        const baseParams = [
          filter.warehouseId ?? null,
          filter.expedienteId ?? null,
          filter.customsAgentId ?? null,
          filter.status ?? null,
          filter.customsChannel ?? null,
          filter.search ?? null,
        ];
        const rowsPromise = this.db.query<ContainerRow>(querySql, [
          ...baseParams,
          filter.cursor ?? null,
          limit + 1,
        ]);

        const summaryCacheKey =
          !filter.cursor &&
          !filter.expedienteId &&
          !filter.status &&
          !filter.customsChannel &&
          !filter.search
            ? `${filter.warehouseId ?? ''}|${filter.customsAgentId ?? ''}`
            : null;
        const cachedSummary = summaryCacheKey ? this.summaryCache.get(summaryCacheKey) : undefined;

        const useSimpleSummary = !filter.customsAgentId;
        const summaryPromise =
          filter.cursor || cachedSummary
            ? Promise.resolve(null)
            : useSimpleSummary
              ? this.db.query<{
                  total: number;
                  in_yard: number;
                  over_free_days: number;
                  with_discrepancy: number;
                }>(CONTAINER_SQL.COUNT_SUMMARY_SIMPLE, [
                  filter.warehouseId ?? null,
                  filter.expedienteId ?? null,
                  filter.status ?? null,
                  filter.customsChannel ?? null,
                  filter.search ?? null,
                ])
              : this.db.query<{
                  total: number;
                  in_yard: number;
                  over_free_days: number;
                  with_discrepancy: number;
                }>(CONTAINER_SQL.COUNT_SUMMARY, baseParams);

        const [rowsRes, summaryRes] = await Promise.all([rowsPromise, summaryPromise]);
        const hasMore = rowsRes.rows.length > limit;
        const pageRows = hasMore ? rowsRes.rows.slice(0, limit) : rowsRes.rows;
        const items = pageRows.map(mapContainerRow);
        const nextCursor = hasMore && items.length > 0 ? items[items.length - 1].id : null;
        const s = summaryRes?.rows[0];
        const summary =
          cachedSummary ??
          (summaryRes
            ? {
                total: s?.total ?? 0,
                inYard: s?.in_yard ?? 0,
                overFreeDays: s?.over_free_days ?? 0,
                withDiscrepancy: s?.with_discrepancy ?? 0,
              }
            : null);

        if (summaryCacheKey && summary && !cachedSummary) {
          this.summaryCache.set(summaryCacheKey, summary);
        }

        return {
          items,
          nextCursor,
          hasMore,
          summary,
        };
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('findAll')),
    );
  }

  public receiveInYard(input: ReceiveContainerInput): Promise<Either<ErrorData, ContainerRecord>> {
    return Either.tryCatchAsync(
      () =>
        this.db.transaction(async (client) => {
          if (input.discrepancy) {
            await client.query(CONTAINER_SQL.INSERT_DISCREPANCY, [
              input.discrepancy.id,
              input.discrepancy.warehouseId,
              input.containerId,
              input.discrepancy.expectedSiglas,
              input.observedSiglas,
              input.discrepancy.expectedSealCode,
              input.observedSealCode,
              input.discrepancy.notes,
            ]);
          }

          const res = await client.query<ContainerRow>(CONTAINER_SQL.UPDATE_RECEIVE_IN_YARD, [
            input.containerId,
            input.observedSealCode,
            Boolean(input.discrepancy),
          ]);
          return mapContainerRow(res.rows[0]);
        }),
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('receiveInYard')),
    );
  }

  public confirmBolipuertosPayment(
    containerId: string,
    paymentReference: string,
  ): Promise<Either<ErrorData, ContainerRecord>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<ContainerRow>(CONTAINER_SQL.UPDATE_BOLIPUERTOS_PAYMENT, [
          containerId,
          paymentReference,
        ]);
        return mapContainerRow(res.rows[0]);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('confirmBolipuertosPayment')),
    );
  }

  public registerSiduneaRelocation(
    containerId: string,
    siduneaReference: string,
  ): Promise<Either<ErrorData, ContainerRecord>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<ContainerRow>(CONTAINER_SQL.UPDATE_SIDUNEA_RELOCATION, [
          containerId,
          siduneaReference,
        ]);
        return mapContainerRow(res.rows[0]);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('registerSiduneaRelocation')),
    );
  }

  public hasSettledPreliquidation(containerId: string): Promise<Either<ErrorData, boolean>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<{ has_settled: boolean }>(
          CONTAINER_SQL.HAS_SETTLED_PRELIQUIDATION,
          [containerId],
        );
        return res.rows[0]?.has_settled ?? false;
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('hasSettledPreliquidation')),
    );
  }

  public issueExitPass(
    containerId: string,
    planilla84Number: string,
    siduneaExitPassNumber: string,
    exitPassNumber: string,
  ): Promise<Either<ErrorData, ContainerRecord>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<ContainerRow>(CONTAINER_SQL.UPDATE_EXIT_PASS, [
          containerId,
          planilla84Number,
          siduneaExitPassNumber,
          exitPassNumber,
        ]);
        return mapContainerRow(res.rows[0]);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('issueExitPass')),
    );
  }

  public withdrawContainer(containerId: string): Promise<Either<ErrorData, ContainerRecord>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<ContainerRow>(CONTAINER_SQL.UPDATE_WITHDRAW, [containerId]);
        return mapContainerRow(res.rows[0]);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('withdrawContainer')),
    );
  }

  public cancelContainer(
    containerId: string,
    reason: string,
  ): Promise<Either<ErrorData, ContainerRecord>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<ContainerRow>(CONTAINER_SQL.UPDATE_CANCEL, [
          containerId,
          reason,
        ]);
        return mapContainerRow(res.rows[0]);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('cancelContainer')),
    );
  }

  public markOver21DaysAlerted(): Promise<Either<ErrorData, string[]>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<{ id: string }>(CONTAINER_SQL.MARK_OVER_21_DAYS_ALERTED);
        return res.rows.map((r) => r.id);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('markOver21DaysAlerted')),
    );
  }

  public markOver35DaysAsLegalAbandonment(): Promise<Either<ErrorData, string[]>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<{ id: string }>(
          CONTAINER_SQL.MARK_OVER_35_DAYS_LEGAL_ABANDONMENT,
        );
        return res.rows.map((r) => r.id);
      },
      (error) =>
        this.pgErrorMapper.toErrorData(error, this.ctx('markOver35DaysAsLegalAbandonment')),
    );
  }

  public reassignExpediente(
    containerId: string,
    targetExpedienteId: string,
  ): Promise<Either<ErrorData, ContainerRecord>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<ContainerRow>(CONTAINER_SQL.REASSIGN_EXPEDIENTE, [
          containerId,
          targetExpedienteId,
        ]);
        return mapContainerRow(res.rows[0]);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('reassignExpediente')),
    );
  }

  public getAccruedChargesData(
    containerId: string,
    customsAgentId?: string,
  ): Promise<Either<ErrorData, ContainerAccruedChargesData | undefined>> {
    return Either.tryCatchAsync(
      async () => {
        const containerRes = await this.db.query<ContainerRow>(CONTAINER_SQL.FIND_BY_ID_FOR_AGENT, [
          containerId,
          customsAgentId ?? null,
        ]);
        const row = containerRes.rows[0];
        if (!row) return undefined;

        const container = mapContainerRow(row);
        const [ctxRes, preRes] = await Promise.all([
          this.db.query<{
            base_storage_usd: number;
            extra_day_usd: number;
            services_usd: number;
          }>(CONTAINER_SQL.GET_ACCRUED_CHARGES_CONTEXT, [container.warehouseId, container.id]),
          this.db.query<{
            id: string;
            correlative: string;
            status: string;
            storage_usd: number;
            extra_storage_usd: number;
            services_usd: number;
            bolipuertos_usd: number;
            discount_usd: number;
            total_usd: number;
          }>(CONTAINER_SQL.GET_LATEST_PRELIQUIDATION, [container.id]),
        ]);

        const ctx = ctxRes.rows[0];
        const pre = preRes.rows[0];

        return {
          container,
          baseStorageUsd: ctx?.base_storage_usd ?? 0,
          extraDayUsd: ctx?.extra_day_usd ?? 0,
          servicesUsd: ctx?.services_usd ?? 0,
          latestPreliquidation: pre
            ? {
                id: pre.id,
                correlative: pre.correlative,
                status: pre.status,
                storageUsd: pre.storage_usd,
                extraStorageUsd: pre.extra_storage_usd,
                servicesUsd: pre.services_usd,
                bolipuertosUsd: pre.bolipuertos_usd,
                discountUsd: pre.discount_usd,
                totalUsd: pre.total_usd,
              }
            : null,
        };
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('getAccruedChargesData')),
    );
  }

  private ctx(operation: string): IDatabaseErrorContext {
    return {
      databaseType: DatabaseType.POSTGRES,
      adapterName: PostgresContainerRepository.name,
      portName: 'IContainerRepository',
      operation,
      module: 'containers',
    };
  }
}
