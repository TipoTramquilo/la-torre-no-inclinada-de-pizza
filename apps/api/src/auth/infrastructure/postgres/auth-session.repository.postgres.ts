import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import { DatabaseType, ERROR_TOKENS } from '@core/errors';
import type { ErrorData, IDatabaseErrorContext, IInfrastructureErrorMapper } from '@core/errors';
import type { UserRole } from '@almacen/contracts';
import { PostgresClient } from '../../../database/infrastructure/postgres/client/postgres.client';
import type {
  AuthSessionRecord,
  AuthUserRecord,
  IAuthSessionRepository,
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

@Injectable()
export class PostgresAuthSessionRepository implements IAuthSessionRepository {
  public constructor(
    private readonly db: PostgresClient,
    @Inject(ERROR_TOKENS.MAPPERS.POSTGRES)
    private readonly pgErrorMapper: IInfrastructureErrorMapper<unknown, IDatabaseErrorContext>,
  ) {}

  public create(session: AuthSessionRecord): Promise<Either<ErrorData, void>> {
    return Either.tryCatchAsync(
      async () => {
        await this.db.query(AUTH_SQL.INSERT_SESSION, [
          session.id,
          session.userId,
          session.tokenHash,
          session.expiresAt.toISOString(),
        ]);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('create')),
    );
  }

  public findActiveUserByTokenHash(
    tokenHash: string,
  ): Promise<Either<ErrorData, AuthUserRecord | undefined>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<UserRow>(AUTH_SQL.FIND_ACTIVE_USER_BY_TOKEN_HASH, [
          tokenHash,
        ]);
        const row = res.rows[0];
        if (!row) return undefined;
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
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('findActiveUserByTokenHash')),
    );
  }

  public revokeByTokenHash(tokenHash: string): Promise<Either<ErrorData, void>> {
    return Either.tryCatchAsync(
      async () => {
        await this.db.query(AUTH_SQL.REVOKE_SESSION_BY_TOKEN_HASH, [tokenHash]);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('revokeByTokenHash')),
    );
  }

  private ctx(operation: string): IDatabaseErrorContext {
    return {
      databaseType: DatabaseType.POSTGRES,
      adapterName: PostgresAuthSessionRepository.name,
      portName: 'IAuthSessionRepository',
      operation,
      module: 'auth',
    };
  }
}
