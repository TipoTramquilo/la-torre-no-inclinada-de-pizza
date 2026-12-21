import { describe, expect, it } from 'vitest';
import { DatabaseType, ErrorLayer } from '@core/errors';
import type { IDatabaseErrorContext } from '@core/errors';
import { PostgresErrorMapper } from './postgres-error.mapper';

describe('PostgresErrorMapper', () => {
  const mapper = new PostgresErrorMapper();
  const baseCtx: IDatabaseErrorContext = {
    databaseType: DatabaseType.POSTGRES,
    adapterName: 'TestDao',
    portName: 'ITestRepository',
    operation: 'save',
    module: 'test',
  };

  it('mapea 23505 a DUPLICATE_RESOURCE_CONSTRAINT sin exponer native.detail en message', () => {
    const native = Object.assign(new Error('duplicate key value'), {
      code: '23505',
      constraint: 'uq_expedientes_correlative',
      detail: 'Key (correlative)=(EXP-2026-0001) already exists.',
    });

    const result = mapper.toErrorData(native, baseCtx);

    expect(result.code).toBe('DUPLICATE_RESOURCE_CONSTRAINT');
    expect(result.layer).toBe(ErrorLayer.INFRASTRUCTURE);
    expect(result.message).not.toContain('EXP-2026-0001');
    expect(result.message).not.toContain('23505');
    expect(result.details?.metadata?.postgresCode).toBe('23505');
  });

  it('mapea 23503 a FOREIGN_KEY_CONSTRAINT', () => {
    const result = mapper.toErrorData({ code: '23503', constraint: 'fk_warehouse' }, baseCtx);
    expect(result.code).toBe('FOREIGN_KEY_CONSTRAINT');
    expect(result.layer).toBe(ErrorLayer.INFRASTRUCTURE);
  });

  it('mapea errores de socket (ECONNREFUSED) a DB_CONNECTION_ERROR', () => {
    const result = mapper.toErrorData({ code: 'ECONNREFUSED', message: 'connect ECONNREFUSED' }, baseCtx);
    expect(result.code).toBe('DB_CONNECTION_ERROR');
    expect(result.layer).toBe(ErrorLayer.INFRASTRUCTURE);
  });

  it('mapea errores desconocidos a INFRA_UNKNOWN_ERROR', () => {
    const result = mapper.toErrorData(new Error('unexpected failure'), baseCtx);
    expect(result.code).toBe('INFRA_UNKNOWN_ERROR');
    expect(result.layer).toBe(ErrorLayer.INFRASTRUCTURE);
  });
});
