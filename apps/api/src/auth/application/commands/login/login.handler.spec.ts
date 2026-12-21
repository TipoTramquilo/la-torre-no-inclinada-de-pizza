import { describe, expect, it, vi } from 'vitest';
import { Either } from '@core/types';
import type { IIdGenerator } from '@core/application/ports/i-id-generator.interface';
import type {
  AuthUserRecord,
  IAuthSessionRepository,
  IAuthUserRepository,
} from '../../ports/i-auth-repositories.interface';
import type { IOpaqueTokenGenerator, IPasswordHasher } from '../../ports/i-auth-security.interface';
import { LoginCommand } from './login.command';
import { LoginHandler } from './login.handler';

describe('LoginHandler (CQRS estricto)', () => {
  const sampleUser: AuthUserRecord = {
    id: '01950000-0000-7000-8000-000000000010',
    email: 'operaciones@agd.local',
    fullName: 'María Operaciones',
    passwordHash: 'scrypt$N=32768,r=8,p=1$salt$hash',
    role: 'OPERATIONS',
    warehouseId: '01950000-0000-7000-8000-000000000001',
    isActive: true,
    createdAt: new Date('2026-12-20T00:00:00Z'),
  };

  const buildHandler = (overrides?: {
    user?: AuthUserRecord;
    passwordMatches?: boolean;
  }) => {
    const userRepo: IAuthUserRepository = {
      findByEmail: vi.fn<IAuthUserRepository['findByEmail']>(async () =>
        Either.right(overrides?.user),
      ),
      findById: vi.fn<IAuthUserRepository['findById']>(async () => Either.right(undefined)),
      findAll: vi.fn<IAuthUserRepository['findAll']>(async () => Either.right([])),
      create: vi.fn<IAuthUserRepository['create']>(),
    };
    const createSessionMock = vi.fn<IAuthSessionRepository['create']>(async () =>
      Either.right(undefined),
    );
    const sessionRepo: IAuthSessionRepository = {
      create: createSessionMock,
      findActiveUserByTokenHash: vi.fn<IAuthSessionRepository['findActiveUserByTokenHash']>(),
      revokeByTokenHash: vi.fn<IAuthSessionRepository['revokeByTokenHash']>(),
    };
    const hasher: IPasswordHasher = {
      hash: vi.fn<IPasswordHasher['hash']>(),
      verify: vi.fn<IPasswordHasher['verify']>(async () =>
        Either.right(overrides?.passwordMatches ?? true),
      ),
    };
    const tokenGen: IOpaqueTokenGenerator = {
      generate: vi.fn<IOpaqueTokenGenerator['generate']>(() => Either.right('opaque-token-123')),
      digest: vi.fn<IOpaqueTokenGenerator['digest']>(() => Either.right('sha256-hash-123')),
    };
    const idGen: IIdGenerator<string> = {
      generateId: vi.fn<() => string>(() => '01950000-0000-7000-8000-000000000099'),
    };
    return {
      handler: new LoginHandler(userRepo, sessionRepo, hasher, tokenGen, idGen),
      createSessionMock,
    };
  };

  it('emite token Bearer y persiste sesión cuando las credenciales son válidas', async () => {
    const { handler, createSessionMock } = buildHandler({ user: sampleUser, passwordMatches: true });

    const res = await handler.execute(
      new LoginCommand({ email: 'OPERACIONES@AGD.LOCAL', password: 'Password123!' }),
    );

    expect(res.isRight()).toBe(true);
    expect(res.getRight().accessToken).toBe('opaque-token-123');
    expect(res.getRight().user.role).toBe('OPERATIONS');
    expect(createSessionMock).toHaveBeenCalledTimes(1);
  });

  it('retorna UNAUTHORIZED_ACCESS cuando la contraseña no coincide', async () => {
    const { handler } = buildHandler({ user: sampleUser, passwordMatches: false });

    const res = await handler.execute(
      new LoginCommand({ email: 'operaciones@agd.local', password: 'WrongPassword!' }),
    );

    expect(res.isLeft()).toBe(true);
    expect(res.getLeft().code).toBe('UNAUTHORIZED_ACCESS');
  });

  it('retorna ACCESS_FORBIDDEN cuando el usuario está inactivo', async () => {
    const { handler } = buildHandler({
      user: { ...sampleUser, isActive: false },
      passwordMatches: true,
    });

    const res = await handler.execute(
      new LoginCommand({ email: 'operaciones@agd.local', password: 'Password123!' }),
    );

    expect(res.isLeft()).toBe(true);
    expect(res.getLeft().code).toBe('ACCESS_FORBIDDEN');
  });
});
