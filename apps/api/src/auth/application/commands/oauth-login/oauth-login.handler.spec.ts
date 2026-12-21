import { describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import { Either } from '@core/types';
import type { IIdGenerator } from '@core/application/ports/i-id-generator.interface';
import type {
  AuthUserRecord,
  IAuthSessionRepository,
  IAuthUserRepository,
} from '../../ports/i-auth-repositories.interface';
import type { IOpaqueTokenGenerator, IPasswordHasher } from '../../ports/i-auth-security.interface';
import { OAuthLoginCommand } from './oauth-login.command';
import { OAuthLoginHandler } from './oauth-login.handler';

describe('OAuthLoginHandler (AGD pre-creado + auto-registro Agente Aduanal)', () => {
  const buildHandler = (existingUser?: AuthUserRecord) => {
    const config = {
      get: (key: string) => (key === 'AGD_CORPORATE_DOMAINS' ? 'agd.local,negroprimero.com' : ''),
    } as unknown as ConfigService;

    const createUserMock = vi.fn<IAuthUserRepository['create']>(async (rec) =>
      Either.right({
        ...rec,
        isActive: true,
        createdAt: new Date('2026-12-20T00:00:00Z'),
      }),
    );

    const userRepo: IAuthUserRepository = {
      findByEmail: vi.fn<IAuthUserRepository['findByEmail']>(async () =>
        Either.right(existingUser),
      ),
      findById: vi.fn<IAuthUserRepository['findById']>(),
      findAll: vi.fn<IAuthUserRepository['findAll']>(),
      create: createUserMock,
    };

    const sessionRepo: IAuthSessionRepository = {
      create: vi.fn<IAuthSessionRepository['create']>(async () => Either.right(undefined)),
      findActiveUserByTokenHash: vi.fn<IAuthSessionRepository['findActiveUserByTokenHash']>(),
      revokeByTokenHash: vi.fn<IAuthSessionRepository['revokeByTokenHash']>(),
    };

    const hasher: IPasswordHasher = {
      hash: vi.fn<IPasswordHasher['hash']>(async () => Either.right('scrypt$hash')),
      verify: vi.fn<IPasswordHasher['verify']>(),
    };

    const tokenGen: IOpaqueTokenGenerator = {
      generate: vi.fn<IOpaqueTokenGenerator['generate']>(() => Either.right('oauth-tok-123')),
      digest: vi.fn<IOpaqueTokenGenerator['digest']>(() => Either.right('sha256-oauth-tok')),
    };

    const idGen: IIdGenerator<string> = {
      generateId: vi.fn<() => string>(() => '01950000-0000-7000-8000-000000000777'),
    };

    return {
      handler: new OAuthLoginHandler(config, userRepo, sessionRepo, hasher, tokenGen, idGen),
      createUserMock,
    };
  };

  it('auto-registra correos externos nuevos como CUSTOMS_AGENT y emite sesión', async () => {
    const { handler, createUserMock } = buildHandler(undefined);

    const res = await handler.execute(
      new OAuthLoginCommand({
        provider: 'google',
        email: 'juan@aduanasexternas.com',
        fullName: 'Juan Aduanal',
      }),
    );

    expect(res.isRight()).toBe(true);
    expect(res.getRight().user.role).toBe('CUSTOMS_AGENT');
    expect(createUserMock).toHaveBeenCalledTimes(1);
  });

  it('bloquea con ACCESS_FORBIDDEN si un correo corporativo AGD no está pre-creado', async () => {
    const { handler, createUserMock } = buildHandler(undefined);

    const res = await handler.execute(
      new OAuthLoginCommand({
        provider: 'microsoft',
        email: 'nuevo@negroprimero.com',
        fullName: 'Empleado Nuevo',
      }),
    );

    expect(res.isLeft()).toBe(true);
    expect(res.getLeft().code).toBe('ACCESS_FORBIDDEN');
    expect(createUserMock).not.toHaveBeenCalled();
  });

  it('permite acceso a un usuario corporativo AGD ya pre-creado y activo', async () => {
    const { handler } = buildHandler({
      id: 'u-corp-1',
      email: 'ops@negroprimero.com',
      fullName: 'Operaciones AGD',
      passwordHash: 'scrypt$x',
      role: 'OPERATIONS',
      warehouseId: 'wh-1',
      isActive: true,
      createdAt: new Date(),
    });

    const res = await handler.execute(
      new OAuthLoginCommand({
        provider: 'microsoft',
        email: 'ops@negroprimero.com',
        fullName: 'Operaciones AGD',
      }),
    );

    expect(res.isRight()).toBe(true);
    expect(res.getRight().user.role).toBe('OPERATIONS');
  });
});
