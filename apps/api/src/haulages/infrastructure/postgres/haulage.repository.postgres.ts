import { Inject, Injectable } from '@nestjs/common';
import { ShortTtlCache } from '@core/infrastructure/cache/short-ttl-cache';
import { Either } from '@core/types';
import { DatabaseType, ERROR_TOKENS } from '@core/errors';
import type { ErrorData, IDatabaseErrorContext, IInfrastructureErrorMapper } from '@core/errors';
import type {
  CarrierType,
  HaulageMilestone,
  HaulageOrigin,
  HaulageSettlementSummaryContract,
  HaulageStatus,
} from '@almacen/contracts';
import { PostgresClient } from '../../../database/infrastructure/postgres/client/postgres.client';
import type {
  CreateHaulageRecord,
  HaulageRecord,
  HaulagesPageResult,
  IHaulageRepository,
  ListHaulagesFilter,
} from '../../application/ports/i-haulage-repository.interface';
import { HAULAGE_SQL } from './constants/haulage.postgres-constants';

interface HaulageRow {
  id: string;
  warehouse_id: string;
  container_id: string;
  container_siglas: string;
  carrier_type: CarrierType;
  carrier_name: string;
  truck_plate: string;
  driver_name: string;
  origin: HaulageOrigin;
  scheduled_at: Date;
  agreed_cost_usd: number;
  status: HaulageStatus;
  departed_at: Date | null;
  loaded_at: Date | null;
  returning_at: Date | null;
  arrived_at_yard_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

function mapHaulageRow(row: HaulageRow): HaulageRecord {
  return {
    id: row.id,
    warehouseId: row.warehouse_id,
    containerId: row.container_id,
    containerSiglas: row.container_siglas,
    carrierType: row.carrier_type,
    carrierName: row.carrier_name,
    truckPlate: row.truck_plate,
    driverName: row.driver_name,
    origin: row.origin,
    scheduledAt: new Date(row.scheduled_at),
    agreedCostUsd: row.agreed_cost_usd,
    status: row.status,
    departedAt: row.departed_at ? new Date(row.departed_at) : null,
    loadedAt: row.loaded_at ? new Date(row.loaded_at) : null,
    returningAt: row.returning_at ? new Date(row.returning_at) : null,
    arrivedAtYardAt: row.arrived_at_yard_at ? new Date(row.arrived_at_yard_at) : null,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

@Injectable()
export class PostgresHaulageRepository implements IHaulageRepository {
  private readonly summaryCache = new ShortTtlCache<{
    total: number;
    active: number;
    own: number;
    ownUsd: number;
    thirdParty: number;
    thirdPartyUsd: number;
  }>();

  public constructor(
    private readonly db: PostgresClient,
    @Inject(ERROR_TOKENS.MAPPERS.POSTGRES)
    private readonly pgErrorMapper: IInfrastructureErrorMapper<unknown, IDatabaseErrorContext>,
  ) {}

  public create(record: CreateHaulageRecord): Promise<Either<ErrorData, HaulageRecord>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<HaulageRow>(HAULAGE_SQL.INSERT, [
          record.id,
          record.warehouseId,
          record.containerId,
          record.carrierType,
          record.carrierName,
          record.truckPlate,
          record.driverName,
          record.origin,
          record.scheduledAt,
          record.agreedCostUsd,
        ]);
        return mapHaulageRow(res.rows[0]);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('create')),
    );
  }

  public findById(id: string): Promise<Either<ErrorData, HaulageRecord | undefined>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<HaulageRow>(HAULAGE_SQL.FIND_BY_ID, [id]);
        return res.rows[0] ? mapHaulageRow(res.rows[0]) : undefined;
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('findById')),
    );
  }

  public findAll(filter: ListHaulagesFilter): Promise<Either<ErrorData, HaulagesPageResult>> {
    return Either.tryCatchAsync(
      async () => {
        const limit = Math.min(Math.max(filter.limit ?? 20, 1), 100);
        const includeSummary = !filter.cursor;
        const baseParams = [
          filter.warehouseId ?? null,
          filter.carrierType ?? null,
          filter.status ?? null,
          filter.search ?? null,
          filter.date ?? null,
        ];

        const querySql =
          filter.sortOrder === 'asc' ? HAULAGE_SQL.FIND_ALL_ASC : HAULAGE_SQL.FIND_ALL_DESC;
        const summaryCacheKey =
          includeSummary && !filter.carrierType && !filter.status && !filter.search && !filter.date
            ? (filter.warehouseId ?? '')
            : null;
        const cachedSummary =
          summaryCacheKey !== null ? this.summaryCache.get(summaryCacheKey) : undefined;
        const useSimpleSummary = !filter.search;

        const [pageRes, summaryRes] = await Promise.all([
          this.db.query<HaulageRow>(querySql, [...baseParams, filter.cursor ?? null, limit + 1]),
          includeSummary && !cachedSummary
            ? useSimpleSummary
              ? this.db.query<{
                  total: number;
                  active: number;
                  own: number;
                  own_usd: number;
                  third_party: number;
                  third_party_usd: number;
                }>(HAULAGE_SQL.COUNT_SUMMARY_SIMPLE, [
                  filter.warehouseId ?? null,
                  filter.carrierType ?? null,
                  filter.status ?? null,
                  filter.date ?? null,
                ])
              : this.db.query<{
                  total: number;
                  active: number;
                  own: number;
                  own_usd: number;
                  third_party: number;
                  third_party_usd: number;
                }>(HAULAGE_SQL.COUNT_SUMMARY, baseParams)
            : Promise.resolve(null),
        ]);

        const hasMore = pageRes.rows.length > limit;
        const pageRows = hasMore ? pageRes.rows.slice(0, limit) : pageRes.rows;
        const items = pageRows.map(mapHaulageRow);
        const nextCursor = hasMore ? (items.at(-1)?.id ?? null) : null;
        const s = summaryRes?.rows[0];
        const summary =
          cachedSummary ??
          (includeSummary
            ? {
                total: s?.total ?? 0,
                active: s?.active ?? 0,
                own: s?.own ?? 0,
                ownUsd: s?.own_usd ?? 0,
                thirdParty: s?.third_party ?? 0,
                thirdPartyUsd: s?.third_party_usd ?? 0,
              }
            : undefined);

        if (summaryCacheKey !== null && summary && !cachedSummary) {
          this.summaryCache.set(summaryCacheKey, summary);
        }

        return {
          items,
          nextCursor,
          hasMore,
          limit,
          ...(summary ? { summary } : {}),
        };
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('findAll')),
    );
  }

  public advanceMilestone(
    haulageId: string,
    milestone: HaulageMilestone,
  ): Promise<Either<ErrorData, HaulageRecord>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<HaulageRow>(HAULAGE_SQL.ADVANCE_MILESTONE, [
          haulageId,
          milestone,
        ]);
        this.summaryCache.clear();
        return mapHaulageRow(res.rows[0]);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('advanceMilestone')),
    );
  }

  public getSettlementSummary(
    warehouseId: string | undefined,
    fromDate: string,
    toDate: string,
  ): Promise<Either<ErrorData, HaulageSettlementSummaryContract>> {
    return Either.tryCatchAsync(
      async () => {
        const params = [warehouseId ?? null, fromDate, toDate];
        const [ownRes, thirdRes] = await Promise.all([
          this.db.query<{
            carrier_name: string;
            driver_name: string;
            completed_trips: number;
            total_usd: number;
          }>(HAULAGE_SQL.SETTLEMENT_OWN_BY_DRIVER, params),
          this.db.query<{
            carrier_name: string;
            completed_trips: number;
            total_usd: number;
          }>(HAULAGE_SQL.SETTLEMENT_THIRD_PARTY_BY_CARRIER, params),
        ]);

        const ownByDriver = ownRes.rows.map((r) => ({
          carrierType: 'OWN' as const,
          carrierName: r.carrier_name,
          driverName: r.driver_name,
          completedTrips: r.completed_trips,
          totalUsd: round2(r.total_usd),
        }));

        const thirdPartyByCarrier = thirdRes.rows.map((r) => ({
          carrierType: 'THIRD_PARTY' as const,
          carrierName: r.carrier_name,
          driverName: null,
          completedTrips: r.completed_trips,
          totalUsd: round2(r.total_usd),
        }));

        return {
          fromDate,
          toDate,
          ownTotalTrips: ownByDriver.reduce((acc, item) => acc + item.completedTrips, 0),
          ownTotalUsd: round2(ownByDriver.reduce((acc, item) => acc + item.totalUsd, 0)),
          thirdPartyTotalTrips: thirdPartyByCarrier.reduce(
            (acc, item) => acc + item.completedTrips,
            0,
          ),
          thirdPartyTotalUsd: round2(
            thirdPartyByCarrier.reduce((acc, item) => acc + item.totalUsd, 0),
          ),
          ownByDriver,
          thirdPartyByCarrier,
        };
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('getSettlementSummary')),
    );
  }

  private ctx(operation: string): IDatabaseErrorContext {
    return {
      databaseType: DatabaseType.POSTGRES,
      adapterName: PostgresHaulageRepository.name,
      portName: 'IHaulageRepository',
      operation,
      module: 'haulages',
    };
  }
}
