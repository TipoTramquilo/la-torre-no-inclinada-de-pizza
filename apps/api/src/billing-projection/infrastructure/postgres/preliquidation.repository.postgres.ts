import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import { DatabaseType, ERROR_TOKENS } from '@core/errors';
import type { ErrorData, IDatabaseErrorContext, IInfrastructureErrorMapper } from '@core/errors';
import type { PreliquidationStatus } from '@almacen/contracts';
import { PostgresClient } from '../../../database/infrastructure/postgres/client/postgres.client';
import type {
  CreatePreliquidationRecord,
  CreateTariffRateRecord,
  IPreliquidationRepository,
  ListPreliquidationsFilter,
  PreliquidationRecord,
  PreliquidationsPageRecord,
  ProjectedBalanceSummary,
  TariffRateRecord,
} from '../../application/ports/i-preliquidation-repository.interface';
import { PRELIQUIDATION_SQL } from './constants/preliquidation.postgres-constants';

interface PreliquidationRow {
  id: string;
  warehouse_id: string;
  container_id: string;
  container_siglas: string;
  correlative: string;
  storage_usd: number;
  extra_storage_usd: number;
  services_usd: number;
  bolipuertos_usd: number;
  discount_usd: number;
  total_usd: number;
  exchange_rate_bcv: number;
  exchange_rate_date: string;
  total_ves: number;
  status: PreliquidationStatus;
  payment_reference: string | null;
  settled_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

function mapRow(row: PreliquidationRow): PreliquidationRecord {
  return {
    id: row.id,
    warehouseId: row.warehouse_id,
    containerId: row.container_id,
    containerSiglas: row.container_siglas,
    correlative: row.correlative,
    storageUsd: row.storage_usd,
    extraStorageUsd: row.extra_storage_usd,
    servicesUsd: row.services_usd,
    bolipuertosUsd: row.bolipuertos_usd,
    discountUsd: row.discount_usd,
    totalUsd: row.total_usd,
    exchangeRateBcv: row.exchange_rate_bcv,
    exchangeRateDate: row.exchange_rate_date,
    totalVes: row.total_ves,
    status: row.status,
    paymentReference: row.payment_reference,
    settledAt: row.settled_at ? new Date(row.settled_at) : null,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

@Injectable()
export class PostgresPreliquidationRepository implements IPreliquidationRepository {
  public constructor(
    private readonly db: PostgresClient,
    @Inject(ERROR_TOKENS.MAPPERS.POSTGRES)
    private readonly pgErrorMapper: IInfrastructureErrorMapper<unknown, IDatabaseErrorContext>,
  ) {}

  public create(
    record: CreatePreliquidationRecord,
  ): Promise<Either<ErrorData, PreliquidationRecord>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<PreliquidationRow>(PRELIQUIDATION_SQL.INSERT, [
          record.id,
          record.warehouseId,
          record.containerId,
          record.storageUsd,
          record.extraStorageUsd,
          record.servicesUsd,
          record.bolipuertosUsd,
          record.discountUsd,
          record.totalUsd,
          record.exchangeRateBcv,
          record.exchangeRateDate,
          record.totalVes,
        ]);
        return mapRow(res.rows[0]);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('create')),
    );
  }

  public findById(id: string): Promise<Either<ErrorData, PreliquidationRecord | undefined>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<PreliquidationRow>(PRELIQUIDATION_SQL.FIND_BY_ID, [id]);
        return res.rows[0] ? mapRow(res.rows[0]) : undefined;
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('findById')),
    );
  }

  public findAll(
    filter: ListPreliquidationsFilter,
  ): Promise<Either<ErrorData, PreliquidationsPageRecord>> {
    return Either.tryCatchAsync(
      async () => {
        const limit = Math.min(Math.max(filter.limit, 1), 100);
        const querySql =
          filter.sortOrder === 'asc'
            ? PRELIQUIDATION_SQL.FIND_ALL_ASC
            : PRELIQUIDATION_SQL.FIND_ALL_DESC;
        const rowsPromise = this.db.query<PreliquidationRow>(querySql, [
          filter.warehouseId ?? null,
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
              issued: number;
              settled: number;
              total_usd: number;
            }>(PRELIQUIDATION_SQL.COUNT_SUMMARY, [
              filter.warehouseId ?? null,
              filter.customsAgentId ?? null,
              filter.status ?? null,
              filter.search ?? null,
            ]);

        const [rowsRes, summaryRes] = await Promise.all([rowsPromise, summaryPromise]);
        const hasMore = rowsRes.rows.length > limit;
        const pageRows = hasMore ? rowsRes.rows.slice(0, limit) : rowsRes.rows;
        const items = pageRows.map(mapRow);
        const nextCursor = hasMore && items.length > 0 ? items[items.length - 1].id : null;
        const s = summaryRes?.rows[0];

        return {
          items,
          nextCursor,
          hasMore,
          summary: summaryRes
            ? {
                total: s?.total ?? 0,
                issued: s?.issued ?? 0,
                settled: s?.settled ?? 0,
                totalUsd: s?.total_usd ?? 0,
              }
            : null,
        };
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('findAll')),
    );
  }

  public markSettled(
    preliquidationId: string,
    paymentReference: string,
  ): Promise<Either<ErrorData, PreliquidationRecord>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<PreliquidationRow>(PRELIQUIDATION_SQL.MARK_SETTLED, [
          preliquidationId,
          paymentReference,
        ]);
        return mapRow(res.rows[0]);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('markSettled')),
    );
  }

  public createTariffRate(
    record: CreateTariffRateRecord,
  ): Promise<Either<ErrorData, TariffRateRecord>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<{
          id: string;
          warehouse_id: string;
          code: string;
          name: string;
          price_usd: number;
          is_active: boolean;
          created_at: Date;
        }>(PRELIQUIDATION_SQL.INSERT_TARIFF, [
          record.id,
          record.warehouseId,
          record.code,
          record.name,
          record.priceUsd,
        ]);
        const r = res.rows[0];
        return {
          id: r.id,
          warehouseId: r.warehouse_id,
          code: r.code,
          name: r.name,
          priceUsd: r.price_usd,
          isActive: r.is_active,
          createdAt: new Date(r.created_at),
        };
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('createTariffRate')),
    );
  }

  public listTariffRates(warehouseId?: string): Promise<Either<ErrorData, TariffRateRecord[]>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<{
          id: string;
          warehouse_id: string;
          code: string;
          name: string;
          price_usd: number;
          is_active: boolean;
          created_at: Date;
        }>(PRELIQUIDATION_SQL.LIST_TARIFFS, [warehouseId ?? null]);
        return res.rows.map((r) => ({
          id: r.id,
          warehouseId: r.warehouse_id,
          code: r.code,
          name: r.name,
          priceUsd: r.price_usd,
          isActive: r.is_active,
          createdAt: new Date(r.created_at),
        }));
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('listTariffRates')),
    );
  }

  public getProjectedBalanceSummary(
    warehouseId?: string,
  ): Promise<Either<ErrorData, ProjectedBalanceSummary>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<{
          projected_revenue_usd: number;
          projected_expense_usd: number;
        }>(PRELIQUIDATION_SQL.PROJECTED_BALANCE, [warehouseId ?? null]);
        const r = res.rows[0];
        return {
          projectedRevenueUsd: r?.projected_revenue_usd ?? 0,
          projectedExpenseUsd: r?.projected_expense_usd ?? 0,
        };
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('getProjectedBalanceSummary')),
    );
  }

  private ctx(operation: string): IDatabaseErrorContext {
    return {
      databaseType: DatabaseType.POSTGRES,
      adapterName: PostgresPreliquidationRepository.name,
      portName: 'IPreliquidationRepository',
      operation,
      module: 'billing-projection',
    };
  }
}
