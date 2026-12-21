import { describe, expect, it, vi } from 'vitest';
import { Either } from '@core/types';
import type {
  ContainerRecord,
  IContainerRepository,
} from '../../ports/i-container-repository.interface';
import { CancelContainerCommand } from './cancel-container.command';
import { CancelContainerHandler } from './cancel-container.handler';

describe('CancelContainerHandler (RF-04 — Anulación auditada)', () => {
  const activeContainer: ContainerRecord = {
    id: '01950000-0000-7000-8000-000000000303',
    warehouseId: '01950000-0000-7000-8000-000000000001',
    expedienteId: '01950000-0000-7000-8000-000000000100',
    siglas: 'HLXU1122334',
    merchandiseType: 'GENERAL',
    expectedSealCode: 'SEAL-001',
    physicalSealCode: null,
    status: 'AT_PORT',
    customsChannel: null,
    receivedAt: null,
    bolipuertosPaymentRef: null,
    bolipuertosPaidAt: null,
    overFreeDaysAlertedAt: null,
    siduneaRelocatedAt: null,
    siduneaReference: null,
    siduneaExitPassNumber: null,
    planilla84Number: null,
    exitPassNumber: null,
    withdrawnAt: null,
    cancelledAt: null,
    cancellationReason: null,
    hasDiscrepancy: false,
    createdAt: new Date('2026-12-01T00:00:00Z'),
    updatedAt: new Date('2026-12-01T00:00:00Z'),
  };

  const buildHandler = (container?: ContainerRecord) => {
    const repo: IContainerRepository = {
      create: vi.fn<IContainerRepository['create']>(),
      findById: vi.fn<IContainerRepository['findById']>(async () => Either.right(container)),
      findAll: vi.fn<IContainerRepository['findAll']>(),
      receiveInYard: vi.fn<IContainerRepository['receiveInYard']>(),
      confirmBolipuertosPayment: vi.fn<IContainerRepository['confirmBolipuertosPayment']>(),
      registerSiduneaRelocation: vi.fn<IContainerRepository['registerSiduneaRelocation']>(),
      hasSettledPreliquidation: vi.fn<IContainerRepository['hasSettledPreliquidation']>(),
      issueExitPass: vi.fn<IContainerRepository['issueExitPass']>(),
      withdrawContainer: vi.fn<IContainerRepository['withdrawContainer']>(),
      cancelContainer: vi.fn<IContainerRepository['cancelContainer']>(async (_id, reason) =>
        Either.right({
          ...(container ?? activeContainer),
          status: 'CANCELLED',
          cancelledAt: new Date(),
          cancellationReason: reason,
        }),
      ),
      markOver21DaysAlerted: vi.fn<IContainerRepository['markOver21DaysAlerted']>(),
      markOver35DaysAsLegalAbandonment:
        vi.fn<IContainerRepository['markOver35DaysAsLegalAbandonment']>(),
      reassignExpediente: vi.fn<IContainerRepository['reassignExpediente']>(),
      getAccruedChargesData: vi.fn<IContainerRepository['getAccruedChargesData']>(),
    };

    return new CancelContainerHandler(repo);
  };

  it('anula un contenedor activo registrando el motivo', async () => {
    const handler = buildHandler(activeContainer);
    const res = await handler.execute(
      new CancelContainerCommand({
        containerId: activeContainer.id,
        reason: 'Excluido por Control de Carga',
      }),
    );

    expect(res.isRight()).toBe(true);
    expect(res.getRight().status).toBe('CANCELLED');
    expect(res.getRight().cancellationReason).toBe('Excluido por Control de Carga');
  });

  it('rechaza con CONTAINER_STATE_CONFLICT si ya fue retirado', async () => {
    const handler = buildHandler({ ...activeContainer, status: 'WITHDRAWN' });
    const res = await handler.execute(
      new CancelContainerCommand({
        containerId: activeContainer.id,
        reason: 'Intento tardío',
      }),
    );

    expect(res.isLeft()).toBe(true);
    expect(res.getLeft().code).toBe('CONTAINER_STATE_CONFLICT');
  });
});
