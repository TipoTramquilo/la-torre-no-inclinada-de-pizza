import { describe, expect, it, vi } from 'vitest';
import { Either } from '@core/types';
import type {
  ContainerRecord,
  IContainerRepository,
} from '../../ports/i-container-repository.interface';
import { WithdrawContainerCommand } from './withdraw-container.command';
import { WithdrawContainerHandler } from './withdraw-container.handler';

describe('WithdrawContainerHandler (RF-15 — Retiro definitivo)', () => {
  const releasedContainer: ContainerRecord = {
    id: '01950000-0000-7000-8000-000000000302',
    warehouseId: '01950000-0000-7000-8000-000000000001',
    expedienteId: '01950000-0000-7000-8000-000000000100',
    siglas: 'CMAU7654321',
    merchandiseType: 'GENERAL',
    expectedSealCode: 'SEAL-001',
    physicalSealCode: 'SEAL-001',
    status: 'RELEASED',
    customsChannel: 'GREEN',
    receivedAt: new Date('2026-12-01T00:00:00Z'),
    bolipuertosPaymentRef: 'BP-100',
    bolipuertosPaidAt: new Date('2026-12-02T00:00:00Z'),
    overFreeDaysAlertedAt: null,
    siduneaRelocatedAt: new Date('2026-12-03T00:00:00Z'),
    siduneaReference: 'SID-2026-99',
    siduneaExitPassNumber: 'SID-PS-88',
    planilla84Number: 'P84-2026-77',
    exitPassNumber: 'PS-INT-001',
    withdrawnAt: null,
    cancelledAt: null,
    cancellationReason: null,
    hasDiscrepancy: false,
    createdAt: new Date('2026-12-01T00:00:00Z'),
    updatedAt: new Date('2026-12-03T00:00:00Z'),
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
      withdrawContainer: vi.fn<IContainerRepository['withdrawContainer']>(async () =>
        Either.right({
          ...(container ?? releasedContainer),
          status: 'WITHDRAWN',
          withdrawnAt: new Date(),
        }),
      ),
      cancelContainer: vi.fn<IContainerRepository['cancelContainer']>(),
      markOver21DaysAlerted: vi.fn<IContainerRepository['markOver21DaysAlerted']>(),
      markOver35DaysAsLegalAbandonment:
        vi.fn<IContainerRepository['markOver35DaysAsLegalAbandonment']>(),
      reassignExpediente: vi.fn<IContainerRepository['reassignExpediente']>(),
      getAccruedChargesData: vi.fn<IContainerRepository['getAccruedChargesData']>(),
    };

    return new WithdrawContainerHandler(repo);
  };

  it('marca el contenedor como WITHDRAWN cuando tiene Pase de Salida y estatus RELEASED', async () => {
    const handler = buildHandler(releasedContainer);
    const res = await handler.execute(new WithdrawContainerCommand(releasedContainer.id));

    expect(res.isRight()).toBe(true);
    expect(res.getRight().status).toBe('WITHDRAWN');
    expect(res.getRight().withdrawnAt).not.toBeNull();
  });

  it('rechaza con CONTAINER_STATE_CONFLICT si el contenedor no está liberado con Pase de Salida', async () => {
    const handler = buildHandler({ ...releasedContainer, status: 'IN_YARD', exitPassNumber: null });
    const res = await handler.execute(new WithdrawContainerCommand(releasedContainer.id));

    expect(res.isLeft()).toBe(true);
    expect(res.getLeft().code).toBe('CONTAINER_STATE_CONFLICT');
  });
});
