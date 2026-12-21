import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import { DatabaseType, ERROR_TOKENS } from '@core/errors';
import type { ErrorData, IDatabaseErrorContext, IInfrastructureErrorMapper } from '@core/errors';
import type { ContainerSize, ContainerStatus, CustomsChannel } from '@almacen/contracts';
import { PostgresClient } from '../../../database/infrastructure/postgres/client/postgres.client';
import type {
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
  size: ContainerSize;
  expected_seal_code: string;
  physical_seal_code: string | null;
  yard_slot: string | null;
  status: ContainerStatus;
  customs_channel: CustomsChannel | null;
  received_at: Date | null;
  sidunea_relocated_at: Date | null;
  sidunea_reference: string | null;
  planilla84_number: string | null;
  exit_pass_number: string | null;
  withdrawn_at: Date | null;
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
    size: row.size,
    expectedSealCode: row.expected_seal_code,
    physicalSealCode: row.physical_seal_code,
    yardSlot: row.yard_slot,
    status: row.status,
    customsChannel: row.customs_channel,
    receivedAt: row.received_at ? new Date(row.received_at) : null,
    siduneaRelocatedAt: row.sidunea_relocated_at ? new Date(row.sidunea_relocated_at) : null,
    siduneaReference: row.sidunea_reference,
    planilla84Number: row.planilla84_number,
    exitPassNumber: row.exit_pass_number,
    withdrawnAt: row.withdrawn_at ? new Date(row.withdrawn_at) : null,
    hasDiscrepancy: row.has_discrepancy,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

@Injectable()
export class PostgresContainerRepository implements IContainerRepository {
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
          record.size,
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
        const rowsPromise = this.db.query<ContainerRow>(CONTAINER_SQL.FIND_ALL, [
          filter.warehouseId ?? null,
          filter.expedienteId ?? null,
          filter.customsAgentId ?? null,
          filter.status ?? null,
          filter.search ?? null,
          filter.cursor ?? null,
          limit + 1,
        ]);

        const summaryPromise = filter.cursor
          ? Promise.resolve(null)
          : this.db.query<{
              total: number;
              in_yard: number;
              over_free_days: number;
              with_discrepancy: number;
            }>(CONTAINER_SQL.COUNT_SUMMARY, [
              filter.warehouseId ?? null,
              filter.expedienteId ?? null,
              filter.customsAgentId ?? null,
              filter.status ?? null,
              filter.search ?? null,
            ]);

        const [rowsRes, summaryRes] = await Promise.all([rowsPromise, summaryPromise]);
        const hasMore = rowsRes.rows.length > limit;
        const pageRows = hasMore ? rowsRes.rows.slice(0, limit) : rowsRes.rows;
        const items = pageRows.map(mapContainerRow);
        const nextCursor = hasMore && items.length > 0 ? items[items.length - 1].id : null;
        const s = summaryRes?.rows[0];

        return {
          items,
          nextCursor,
          hasMore,
          summary: summaryRes
            ? {
                total: s?.total ?? 0,
                inYard: s?.in_yard ?? 0,
                overFreeDays: s?.over_free_days ?? 0,
                withDiscrepancy: s?.with_discrepancy ?? 0,
              }
            : null,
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
            input.yardSlot,
            Boolean(input.discrepancy),
          ]);
          return mapContainerRow(res.rows[0]);
        }),
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('receiveInYard')),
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

  public issueExitPass(
    containerId: string,
    planilla84Number: string,
    exitPassNumber: string,
  ): Promise<Either<ErrorData, ContainerRecord>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<ContainerRow>(CONTAINER_SQL.UPDATE_EXIT_PASS, [
          containerId,
          planilla84Number,
          exitPassNumber,
        ]);
        return mapContainerRow(res.rows[0]);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('issueExitPass')),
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
