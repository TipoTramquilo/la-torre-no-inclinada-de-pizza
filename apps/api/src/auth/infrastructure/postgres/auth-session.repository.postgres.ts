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

interface CachedSessionEntry {
  user: AuthUserRecord;
  expiresAt: number;
}

const DEFAULT_SESSION_CACHE_TTL_MS = 30_000;
const MAX_SESSION_CACHE_ENTRIES = 500;

@Injectable()
export class PostgresAuthSessionRepository implements IAuthSessionRepository {
  private readonly sessionCache = new Map<string, CachedSessionEntry>();
  private readonly inFlightLookups = new Map<string, Promise<AuthUserRecord | undefined>>();
  private readonly cacheTtlMs: number;

  public constructor(
    private readonly db: PostgresClient,
    @Inject(ERROR_TOKENS.MAPPERS.POSTGRES)
    private readonly pgErrorMapper: IInfrastructureErrorMapper<unknown, IDatabaseErrorContext>,
  ) {
    const parsedTtl = Number.parseInt(process.env.AUTH_SESSION_CACHE_TTL_MS ?? '', 10);
    this.cacheTtlMs =
      Number.isFinite(parsedTtl) && parsedTtl >= 0 ? parsedTtl : DEFAULT_SESSION_CACHE_TTL_MS;
  }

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
        if (this.cacheTtlMs > 0) {
          const cached = this.sessionCache.get(tokenHash);
          if (cached && cached.expiresAt > Date.now()) {
            return cached.user;
          }
          if (cached) {
            this.sessionCache.delete(tokenHash);
          }
        }

        const pending = this.inFlightLookups.get(tokenHash);
        if (pending) {
          return pending;
        }

        const lookupPromise = (async (): Promise<AuthUserRecord | undefined> => {
          try {
            const res = await this.db.query<UserRow>(AUTH_SQL.FIND_ACTIVE_USER_BY_TOKEN_HASH, [
              tokenHash,
            ]);
            const row = res.rows[0];
            if (!row) return undefined;
            const user: AuthUserRecord = {
              id: row.id,
              email: row.email,
              fullName: row.full_name,
              passwordHash: row.password_hash,
              role: row.role,
              warehouseId: row.warehouse_id,
              isActive: row.is_active,
              createdAt: new Date(row.created_at),
            };
            if (this.cacheTtlMs > 0) {
              if (this.sessionCache.size >= MAX_SESSION_CACHE_ENTRIES) {
                const oldestKey = this.sessionCache.keys().next().value;
                if (oldestKey !== undefined) {
                  this.sessionCache.delete(oldestKey);
                }
              }
              this.sessionCache.set(tokenHash, {
                user,
                expiresAt: Date.now() + this.cacheTtlMs,
              });
            }
            return user;
          } finally {
            this.inFlightLookups.delete(tokenHash);
          }
        })();

        this.inFlightLookups.set(tokenHash, lookupPromise);
        return lookupPromise;
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('findActiveUserByTokenHash')),
    );
  }

  public revokeByTokenHash(tokenHash: string): Promise<Either<ErrorData, void>> {
    this.sessionCache.delete(tokenHash);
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
