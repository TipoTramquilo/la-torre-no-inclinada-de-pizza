import { describe, expect, it, vi } from 'vitest';
import { Either } from '@core/types';
import { AppErrorFactory, createApplicationContext, ErrorData, ErrorLayer } from '@core/errors';
import { RequestContext } from '@core/infrastructure/context/request-context';
import type { ILogger } from '../log/logger.interface';
import type { IIdGenerator } from '../../ports/i-id-generator.interface';
import type { AuditLogEntry, IAuditLogRepository } from './audit-log.repository.port';
import { sanitizeAuditPayload, withAudit } from './audit.decorator';

describe('@Audit aspect (ISO 9001)', () => {
  const createDeps = (recordImpl?: (entry: AuditLogEntry) => Promise<Either<ErrorData, void>>) => {
    const entries: AuditLogEntry[] = [];
    const repository: IAuditLogRepository = {
      record: vi.fn<(entry: AuditLogEntry) => Promise<Either<ErrorData, void>>>(async (entry) => {
        if (recordImpl) return recordImpl(entry);
        entries.push(entry);
        return Either.right(undefined);
      }),
    };
    const idGenerator: IIdGenerator<string> = {
      generateId: vi.fn<() => string>(() => '01950000-0000-7000-8000-000000000001'),
    };
    const errorMock = vi.fn<ILogger['error']>();
    const logger: ILogger = {
      log: vi.fn<ILogger['log']>(),
      warn: vi.fn<ILogger['warn']>(),
      error: errorMock,
      debug: vi.fn<ILogger['debug']>(),
      child: vi.fn<ILogger['child']>(),
    };
    return { entries, repository, idGenerator, logger, errorMock };
  };

  it('sanitiza campos sensibles antes de persistir el payload', () => {
    const sanitized = sanitizeAuditPayload({
      containerId: 'c-1',
      password: 'secret-password',
      authToken: 'tok-123',
      nested: { apiKey: 'k-999', sealCode: 'SL-01' },
    });

    expect(sanitized.containerId).toBe('c-1');
    expect(sanitized.password).toBe('[REDACTED]');
    expect(sanitized.authToken).toBe('[REDACTED]');
    expect((sanitized.nested as Record<string, unknown>).apiKey).toBe('[REDACTED]');
    expect((sanitized.nested as Record<string, unknown>).sealCode).toBe('SL-01');
  });

  it('persiste auditoría SUCCESS con actor del RequestContext', async () => {
    const deps = createDeps();
    const handler = withAudit(
      {
        execute: async (_command: unknown) => Either.right({ ok: true }),
      },
      {
        action: 'CONTAINER_REASSIGNED',
        resourceType: 'Container',
        resourceIdFrom: (cmd: unknown) => (cmd as { containerId: string }).containerId,
      },
      deps,
    );

    const res = await RequestContext.run(
      {
        requestId: 'req-123',
        actor: {
          kind: 'USER',
          id: 'user-1',
          role: 'OPERATIONS',
          warehouseId: 'wh-1',
        },
      },
      () => handler.execute({ containerId: 'cont-42', targetExpedienteId: 'exp-9' }),
    );

    expect(Either.isEither(res) && res.isRight()).toBe(true);
    expect(deps.entries).toHaveLength(1);
    expect(deps.entries[0]).toMatchObject({
      action: 'CONTAINER_REASSIGNED',
      resourceType: 'Container',
      resourceId: 'cont-42',
      warehouseId: 'wh-1',
      actorType: 'USER',
      actorId: 'user-1',
      actorRole: 'OPERATIONS',
      outcome: 'SUCCESS',
      errorCode: null,
      correlationId: 'req-123',
    });
  });

  it('hace fallback a logger.error sin tumbar la operación cuando falla Postgres y strict es false', async () => {
    const dbErr = new ErrorData(
      'DB_CONNECTION_ERROR',
      'Could not connect',
      ErrorLayer.INFRASTRUCTURE,
    );
    const deps = createDeps(async () => Either.left(dbErr));

    const handler = withAudit(
      {
        execute: async (_command: unknown) => Either.right({ id: 'exp-1' }),
      },
      {
        action: 'EXPEDIENTE_CREATED',
        resourceType: 'Expediente',
      },
      deps,
    );

    const res = await handler.execute({ masterBl: 'MBL-1' });

    expect(Either.isEither(res) && res.isRight()).toBe(true);
    expect(deps.errorMock).toHaveBeenCalledTimes(1);
  });

  it('registra outcome FAILURE y errorCode cuando el handler retorna Either.left', async () => {
    const deps = createDeps();
    const conflict = AppErrorFactory.conflict(
      createApplicationContext('reassignContainer', { resourceType: 'Container' }),
      'Conflicto de estado',
    );
    const handler = withAudit(
      {
        execute: async (_command: unknown) => Either.left(conflict),
      },
      {
        action: 'CONTAINER_REASSIGNED',
        resourceType: 'Container',
      },
      deps,
    );

    const res = await handler.execute({ containerId: 'cont-99' });

    expect(Either.isEither(res) && res.isLeft()).toBe(true);
    expect(deps.entries).toHaveLength(1);
    expect(deps.entries[0].outcome).toBe('FAILURE');
    expect(deps.entries[0].errorCode).toBe(conflict.code);
  });
});
