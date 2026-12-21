import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import { DatabaseType, ERROR_TOKENS } from '@core/errors';
import type { ErrorData, IDatabaseErrorContext, IInfrastructureErrorMapper } from '@core/errors';
import type { UserRole } from '@almacen/contracts';
import { PostgresClient } from '../../../database/infrastructure/postgres/client/postgres.client';
import type {
  AuthUserRecord,
  CreateAuthUserRecord,
  IAuthUserRepository,
} from '../../application/ports/i-auth-repositories.interface';
import { AUTH_SQL } from './constants/auth.postgres-constants';

interface UserRow {
  id: string;
  email: string;
  full_name: string;
  password_hash: string;
  role: UserRole;
  warehouse_id: string | null;
  is_active: boolean;
  created_at: Date;
}

function mapUserRow(row: UserRow): AuthUserRecord {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    passwordHash: row.password_hash,
    role: row.role,
    warehouseId: row.warehouse_id,
    isActive: row.is_active,
    createdAt: new Date(row.created_at),
  };
}

@Injectable()
export class PostgresAuthUserRepository implements IAuthUserRepository {
  public constructor(
    private readonly db: PostgresClient,
    @Inject(ERROR_TOKENS.MAPPERS.POSTGRES)
    private readonly pgErrorMapper: IInfrastructureErrorMapper<unknown, IDatabaseErrorContext>,
  ) {}

  public findByEmail(email: string): Promise<Either<ErrorData, AuthUserRecord | undefined>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<UserRow>(AUTH_SQL.FIND_USER_BY_EMAIL, [email]);
        return res.rows[0] ? mapUserRow(res.rows[0]) : undefined;
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('findByEmail')),
    );
  }

  public findById(id: string): Promise<Either<ErrorData, AuthUserRecord | undefined>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<UserRow>(AUTH_SQL.FIND_USER_BY_ID, [id]);
        return res.rows[0] ? mapUserRow(res.rows[0]) : undefined;
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('findById')),
    );
  }

  public findAll(): Promise<Either<ErrorData, AuthUserRecord[]>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<UserRow>(AUTH_SQL.LIST_USERS);
        return res.rows.map(mapUserRow);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('findAll')),
    );
  }

  public create(record: CreateAuthUserRecord): Promise<Either<ErrorData, AuthUserRecord>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<UserRow>(AUTH_SQL.INSERT_USER, [
          record.id,
          record.email,
          record.fullName,
          record.passwordHash,
          record.role,
          record.warehouseId,
        ]);
        return mapUserRow(res.rows[0]);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('create')),
    );
  }

  private ctx(operation: string): IDatabaseErrorContext {
    return {
      databaseType: DatabaseType.POSTGRES,
      adapterName: PostgresAuthUserRepository.name,
      portName: 'IAuthUserRepository',
      operation,
      module: 'auth',
    };
  }
}
