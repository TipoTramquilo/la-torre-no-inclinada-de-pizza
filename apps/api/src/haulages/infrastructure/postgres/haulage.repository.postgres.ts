import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import { DatabaseType, ERROR_TOKENS } from '@core/errors';
import type { ErrorData, IDatabaseErrorContext, IInfrastructureErrorMapper } from '@core/errors';
import type { CarrierType, HaulageMilestone, HaulageStatus } from '@almacen/contracts';
import { PostgresClient } from '../../../database/infrastructure/postgres/client/postgres.client';
import type {
  CreateHaulageRecord,
  HaulageRecord,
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

@Injectable()
export class PostgresHaulageRepository implements IHaulageRepository {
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

  public findAll(filter: ListHaulagesFilter): Promise<Either<ErrorData, HaulageRecord[]>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<HaulageRow>(HAULAGE_SQL.FIND_ALL, [
          filter.warehouseId ?? null,
          filter.carrierType ?? null,
          filter.status ?? null,
          filter.search ?? null,
        ]);
        return res.rows.map(mapHaulageRow);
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
        return mapHaulageRow(res.rows[0]);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('advanceMilestone')),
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
