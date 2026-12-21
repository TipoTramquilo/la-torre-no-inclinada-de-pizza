import { describe, expect, it } from 'vitest';
import { AppErrorFactory, createApplicationContext, ErrorData, ErrorLayer } from '../index';
import { ProblemDetailsMapper } from './rfc-9457-problem-details.mapper';

describe('ProblemDetailsMapper (RFC 9457)', () => {
  const mapper = new ProblemDetailsMapper();

  it('oculta detalles técnicos en errores 5xx de infraestructura', () => {
    const infraErr = new ErrorData(
      'INFRA_UNKNOWN_ERROR',
      'FATAL: password authentication failed for user almacen_user on 10.0.0.5',
      ErrorLayer.INFRASTRUCTURE,
    );

    const problem = mapper.toResponse(infraErr, '/api/expedientes');

    expect(problem.status).toBe(500);
    expect(problem.type).toBe('https://agd.negroprimero.local/errors/internal-server-error');
    expect(problem.detail).not.toContain('almacen_user');
    expect(problem.detail).not.toContain('10.0.0.5');
  });

  it('preserva detail y status en errores de aplicación 4xx', () => {
    const notFound = AppErrorFactory.notFound(
      createApplicationContext('getExpediente', {
        resourceType: 'Expediente',
        resourceTargetId: 'EXP-001',
      }),
      'Expediente no encontrado',
    );

    const problem = mapper.toResponse(notFound, '/api/expedientes/EXP-001');

    expect(problem.status).toBe(404);
    expect(problem.type).toBe('https://agd.negroprimero.local/errors/resource-not-found');
    expect(problem.detail).toBe('Expediente no encontrado');
    expect(problem.instance).toBe('/api/expedientes/EXP-001');
  });
});
