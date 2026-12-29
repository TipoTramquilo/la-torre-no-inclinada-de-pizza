import { Inject, Injectable } from '@nestjs/common';
import { ShortTtlCache } from '@core/infrastructure/cache/short-ttl-cache';
import { Either } from '@core/types';
import { DatabaseType, ERROR_TOKENS } from '@core/errors';
import type { ErrorData, IDatabaseErrorContext, IInfrastructureErrorMapper } from '@core/errors';
import type {
  ContainerStatus,
  PreliquidationStatus,
  ProjectedBreakdownItemContract,
  TariffRateKind,
} from '@almacen/contracts';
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
  UpdateTariffRateRecord,
} from '../../application/ports/i-preliquidation-repository.interface';
import {
  buildCountPreliquidationsSummaryQuery,
  buildFindAllPreliquidationsQuery,
  PRELIQUIDATION_SQL,
} from './constants/preliquidation.postgres-constants';

interface PreliquidationRow {
  id: string;
  warehouse_id: string;
  container_id: string;
  container_siglas: string;
  correlative: string;
  storage_usd: number;
  extra_storage_usd: number;
  services_usd: number;
  discount_usd: number;
  total_usd: number;
  exchange_rate_bcv: number;
  exchange_rate_date: string;
  total_ves: number;
  status: PreliquidationStatus;
  payment_reference: string | null;
  settled_at: Date | null;
  cancelled_at: Date | null;
  cancellation_reason: string | null;
  created_at: Date;
  updated_at: Date;
}

interface BreakdownRow {
  label: string;
  containers_count: number;
  projected_revenue_usd: number;
  projected_expense_usd: number;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function mapBreakdown(rows: BreakdownRow[]): ProjectedBreakdownItemContract[] {
  return rows.map((r) => {
    const rev = round2(r.projected_revenue_usd);
    const exp = round2(r.projected_expense_usd);
    return {
      label: r.label,
      containersCount: r.containers_count,
      projectedRevenueUsd: rev,
      projectedExpenseUsd: exp,
      projectedNetUsd: round2(rev - exp),
    };
  });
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
    discountUsd: row.discount_usd,
    totalUsd: row.total_usd,
    exchangeRateBcv: row.exchange_rate_bcv,
    exchangeRateDate: row.exchange_rate_date,
    totalVes: row.total_ves,
    status: row.status,
    paymentReference: row.payment_reference,
    settledAt: row.settled_at ? new Date(row.settled_at) : null,
    cancelledAt: row.cancelled_at ? new Date(row.cancelled_at) : null,
    cancellationReason: row.cancellation_reason,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

@Injectable()
export class PostgresPreliquidationRepository implements IPreliquidationRepository {
  private readonly summaryCache = new ShortTtlCache<{
    total: number;
    issued: number;
    settled: number;
    totalUsd: number;
  }>();

  public constructor(
    private readonly db: PostgresClient,
    @Inject(ERROR_TOKENS.MAPPERS.POSTGRES)
    private readonly pgErrorMapper: IInfrastructureErrorMapper<unknown, IDatabaseErrorContext>,
  ) {}

  public findContainerStatus(
    containerId: string,
  ): Promise<Either<ErrorData, ContainerStatus | undefined>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<{ status: ContainerStatus }>(
          PRELIQUIDATION_SQL.FIND_CONTAINER_STATUS,
          [containerId],
        );
        return res.rows[0]?.status;
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('findContainerStatus')),
    );
  }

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
          record.discountUsd,
          record.totalUsd,
          record.exchangeRateBcv,
          record.exchangeRateDate,
          record.totalVes,
        ]);
        this.summaryCache.clear();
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
        const rowsQuery = buildFindAllPreliquidationsQuery({ ...filter, limit: limit + 1 });
        const rowsPromise = this.db.query<PreliquidationRow>(rowsQuery.sql, rowsQuery.params);

        const summaryCacheKey =
          !filter.cursor && !filter.status && !filter.search
            ? `${filter.warehouseId ?? ''}|${filter.customsAgentId ?? ''}`
            : null;
        const cachedSummary = summaryCacheKey ? this.summaryCache.get(summaryCacheKey) : undefined;

        const summaryQuery =
          filter.cursor || cachedSummary ? null : buildCountPreliquidationsSummaryQuery(filter);
        const summaryPromise = summaryQuery
          ? this.db.query<{
              total: number;
              issued: number;
              settled: number;
              total_usd: number;
            }>(summaryQuery.sql, summaryQuery.params)
          : Promise.resolve(null);

        const [rowsRes, summaryRes] = await Promise.all([rowsPromise, summaryPromise]);
        const hasMore = rowsRes.rows.length > limit;
        const pageRows = hasMore ? rowsRes.rows.slice(0, limit) : rowsRes.rows;
        const items = pageRows.map(mapRow);
        const nextCursor = hasMore && items.length > 0 ? items[items.length - 1].id : null;
        const s = summaryRes?.rows[0];
        const summary =
          cachedSummary ??
          (summaryRes
            ? {
                total: s?.total ?? 0,
                issued: s?.issued ?? 0,
                settled: s?.settled ?? 0,
                totalUsd: s?.total_usd ?? 0,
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
        this.summaryCache.clear();
        return mapRow(res.rows[0]);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('markSettled')),
    );
  }

  public markCancelled(
    preliquidationId: string,
    reason: string,
  ): Promise<Either<ErrorData, PreliquidationRecord>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<PreliquidationRow>(PRELIQUIDATION_SQL.MARK_CANCELLED, [
          preliquidationId,
          reason,
        ]);
        return mapRow(res.rows[0]);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('markCancelled')),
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
          kind: TariffRateKind;
          price_usd: number;
          is_active: boolean;
          created_at: Date;
        }>(PRELIQUIDATION_SQL.INSERT_TARIFF, [
          record.id,
          record.warehouseId,
          record.code,
          record.name,
          record.kind,
          record.priceUsd,
        ]);
        const r = res.rows[0];
        return {
          id: r.id,
          warehouseId: r.warehouse_id,
          code: r.code,
          name: r.name,
          kind: r.kind,
          priceUsd: r.price_usd,
          isActive: r.is_active,
          createdAt: new Date(r.created_at),
        };
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('createTariffRate')),
    );
  }

  public updateTariffRate(
    record: UpdateTariffRateRecord,
  ): Promise<Either<ErrorData, TariffRateRecord | undefined>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<{
          id: string;
          warehouse_id: string;
          code: string;
          name: string;
          kind: TariffRateKind;
          price_usd: number;
          is_active: boolean;
          created_at: Date;
        }>(PRELIQUIDATION_SQL.UPDATE_TARIFF, [
          record.id,
          record.name ?? null,
          record.priceUsd ?? null,
          record.isActive ?? null,
        ]);
        const r = res.rows[0];
        if (!r) return undefined;
        return {
          id: r.id,
          warehouseId: r.warehouse_id,
          code: r.code,
          name: r.name,
          kind: r.kind,
          priceUsd: r.price_usd,
          isActive: r.is_active,
          createdAt: new Date(r.created_at),
        };
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('updateTariffRate')),
    );
  }

  public findTariffRateById(id: string): Promise<Either<ErrorData, TariffRateRecord | undefined>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<{
          id: string;
          warehouse_id: string;
          code: string;
          name: string;
          kind: TariffRateKind;
          price_usd: number;
          is_active: boolean;
          created_at: Date;
        }>(PRELIQUIDATION_SQL.FIND_TARIFF_BY_ID, [id]);
        const r = res.rows[0];
        if (!r) return undefined;
        return {
          id: r.id,
          warehouseId: r.warehouse_id,
          code: r.code,
          name: r.name,
          kind: r.kind,
          priceUsd: r.price_usd,
          isActive: r.is_active,
          createdAt: new Date(r.created_at),
        };
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('findTariffRateById')),
    );
  }

  public softDeleteTariffRate(id: string): Promise<Either<ErrorData, boolean>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<{ id: string }>(PRELIQUIDATION_SQL.SOFT_DELETE_TARIFF, [
          id,
        ]);
        return res.rows.length > 0;
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('softDeleteTariffRate')),
    );
  }

  public listTariffRates(
    warehouseId?: string,
    includeInactive = false,
  ): Promise<Either<ErrorData, TariffRateRecord[]>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<{
          id: string;
          warehouse_id: string;
          code: string;
          name: string;
          kind: TariffRateKind;
          price_usd: number;
          is_active: boolean;
          created_at: Date;
        }>(PRELIQUIDATION_SQL.LIST_TARIFFS, [warehouseId ?? null, includeInactive]);
        return res.rows.map((r) => ({
          id: r.id,
          warehouseId: r.warehouse_id,
          code: r.code,
          name: r.name,
          kind: r.kind,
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
        const param = [warehouseId ?? null];
        const [summaryRes, consigneeRes, agentRes, serviceRes] = await Promise.all([
          this.db.query<{
            preliquidated_revenue_usd: number;
            estimated_transit_yard_usd: number;
            projected_expense_usd: number;
            in_transit_containers: number;
            in_yard_containers: number;
            preliquidated_containers: number;
          }>(PRELIQUIDATION_SQL.PROJECTED_BALANCE, param),
          this.db.query<BreakdownRow>(PRELIQUIDATION_SQL.PROJECTED_BY_CONSIGNEE, param),
          this.db.query<BreakdownRow>(PRELIQUIDATION_SQL.PROJECTED_BY_AGENT, param),
          this.db.query<BreakdownRow>(PRELIQUIDATION_SQL.PROJECTED_BY_SERVICE, param),
        ]);

        const r = summaryRes.rows[0];
        const preliquidatedRevenueUsd = round2(r?.preliquidated_revenue_usd ?? 0);
        const estimatedTransitAndYardRevenueUsd = round2(r?.estimated_transit_yard_usd ?? 0);

        return {
          projectedRevenueUsd: round2(preliquidatedRevenueUsd + estimatedTransitAndYardRevenueUsd),
          projectedExpenseUsd: round2(r?.projected_expense_usd ?? 0),
          inTransitContainers: r?.in_transit_containers ?? 0,
          inYardContainers: r?.in_yard_containers ?? 0,
          preliquidatedContainers: r?.preliquidated_containers ?? 0,
          estimatedTransitAndYardRevenueUsd,
          byConsignee: mapBreakdown(consigneeRes.rows),
          byCustomsAgent: mapBreakdown(agentRes.rows),
          byServiceType: mapBreakdown(serviceRes.rows),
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
