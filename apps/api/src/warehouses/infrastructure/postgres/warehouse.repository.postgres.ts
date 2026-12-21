import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import { DatabaseType, ERROR_TOKENS } from '@core/errors';
import type { ErrorData, IDatabaseErrorContext, IInfrastructureErrorMapper } from '@core/errors';
import { PostgresClient } from '../../../database/infrastructure/postgres/client/postgres.client';
import type {
  CreateWarehouseRecord,
  IWarehouseRepository,
  UpdateWarehouseRecord,
  WarehouseRecord,
} from '../../application/ports/i-warehouse-repository.interface';
import { WAREHOUSE_SQL } from './constants/warehouse.postgres-constants';

interface WarehouseRow {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
  created_at: Date;
}

function mapWarehouseRow(row: WarehouseRow): WarehouseRecord {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    isActive: row.is_active,
    createdAt: new Date(row.created_at),
  };
}

@Injectable()
export class PostgresWarehouseRepository implements IWarehouseRepository {
  public constructor(
    private readonly db: PostgresClient,
    @Inject(ERROR_TOKENS.MAPPERS.POSTGRES)
    private readonly pgErrorMapper: IInfrastructureErrorMapper<unknown, IDatabaseErrorContext>,
  ) {}

  public findAll(): Promise<Either<ErrorData, WarehouseRecord[]>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<WarehouseRow>(WAREHOUSE_SQL.FIND_ALL);
        return res.rows.map(mapWarehouseRow);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('findAll')),
    );
  }

  public create(record: CreateWarehouseRecord): Promise<Either<ErrorData, WarehouseRecord>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<WarehouseRow>(WAREHOUSE_SQL.INSERT, [
          record.id,
          record.code,
          record.name,
        ]);
        return mapWarehouseRow(res.rows[0]);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('create')),
    );
  }

  public update(
    record: UpdateWarehouseRecord,
  ): Promise<Either<ErrorData, WarehouseRecord | undefined>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<WarehouseRow>(WAREHOUSE_SQL.UPDATE, [
          record.id,
          record.code ?? null,
          record.name ?? null,
          record.isActive ?? null,
        ]);
        return res.rows[0] ? mapWarehouseRow(res.rows[0]) : undefined;
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('update')),
    );
  }

  private ctx(operation: string): IDatabaseErrorContext {
    return {
      databaseType: DatabaseType.POSTGRES,
      adapterName: PostgresWarehouseRepository.name,
      portName: 'IWarehouseRepository',
      operation,
      module: 'warehouses',
    };
  }
}
