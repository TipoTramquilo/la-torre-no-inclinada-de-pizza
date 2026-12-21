import type { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type { UserRole } from '@almacen/contracts';

export interface AuthUserRecord {
  id: string;
  email: string;
  fullName: string;
  passwordHash: string;
  role: UserRole;
  warehouseId: string | null;
  isActive: boolean;
  createdAt: Date;
}

export interface CreateAuthUserRecord {
  id: string;
  email: string;
  fullName: string;
  passwordHash: string;
  role: UserRole;
  warehouseId: string | null;
}

export interface IAuthUserRepository {
  findByEmail(email: string): Promise<Either<ErrorData, AuthUserRecord | undefined>>;
  findById(id: string): Promise<Either<ErrorData, AuthUserRecord | undefined>>;
  findAll(): Promise<Either<ErrorData, AuthUserRecord[]>>;
  create(record: CreateAuthUserRecord): Promise<Either<ErrorData, AuthUserRecord>>;
}

export interface AuthSessionRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
}

export interface IAuthSessionRepository {
  create(session: AuthSessionRecord): Promise<Either<ErrorData, void>>;
  findActiveUserByTokenHash(tokenHash: string): Promise<Either<ErrorData, AuthUserRecord | undefined>>;
  revokeByTokenHash(tokenHash: string): Promise<Either<ErrorData, void>>;
}
