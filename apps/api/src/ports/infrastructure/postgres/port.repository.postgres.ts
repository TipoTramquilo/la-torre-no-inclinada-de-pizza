import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import { DatabaseType, ERROR_TOKENS } from '@core/errors';
import type { ErrorData, IDatabaseErrorContext, IInfrastructureErrorMapper } from '@core/errors';
import { PostgresClient } from '../../../database/infrastructure/postgres/client/postgres.client';
import type {
  CreatePortRecord,
  IPortRepository,
  PortRecord,
  UpdatePortRecord,
} from '../../application/ports/i-port-repository.interface';
import { PORT_SQL } from './constants/port.postgres-constants';

interface PortRow {
  id: string;
  code: string;
  name: string;
  city: string | null;
  is_active: boolean;
  created_at: Date;
}

function mapPortRow(row: PortRow): PortRecord {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    city: row.city,
    isActive: row.is_active,
    createdAt: new Date(row.created_at),
  };
}

@Injectable()
export class PostgresPortRepository implements IPortRepository {
  public constructor(
    private readonly db: PostgresClient,
    @Inject(ERROR_TOKENS.MAPPERS.POSTGRES)
    private readonly pgErrorMapper: IInfrastructureErrorMapper<unknown, IDatabaseErrorContext>,
  ) {}

  public findAll(): Promise<Either<ErrorData, PortRecord[]>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<PortRow>(PORT_SQL.FIND_ALL);
        return res.rows.map(mapPortRow);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('findAll')),
    );
  }

  public create(record: CreatePortRecord): Promise<Either<ErrorData, PortRecord>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<PortRow>(PORT_SQL.INSERT, [
          record.id,
          record.code,
          record.name,
          record.city,
        ]);
        return mapPortRow(res.rows[0]);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('create')),
    );
  }

  public update(record: UpdatePortRecord): Promise<Either<ErrorData, PortRecord | undefined>> {
    return Either.tryCatchAsync(
      async () => {
        const hasCity = record.city !== undefined;
        const res = await this.db.query<PortRow>(PORT_SQL.UPDATE, [
          record.id,
          record.code ?? null,
          record.name ?? null,
          hasCity,
          record.city ?? null,
          record.isActive ?? null,
        ]);
        return res.rows[0] ? mapPortRow(res.rows[0]) : undefined;
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('update')),
    );
  }

  private ctx(operation: string): IDatabaseErrorContext {
    return {
      databaseType: DatabaseType.POSTGRES,
      adapterName: PostgresPortRepository.name,
      portName: 'IPortRepository',
      operation,
      module: 'ports',
    };
  }
}
