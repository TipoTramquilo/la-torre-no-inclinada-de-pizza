import { describe, expect, it, vi } from 'vitest';
import { Either } from '@core/types';
import type {
  ContainerRecord,
  IContainerRepository,
} from '../../ports/i-container-repository.interface';
import { IssueExitPassCommand } from './issue-exit-pass.command';
import { IssueExitPassHandler } from './issue-exit-pass.handler';

describe('IssueExitPassHandler (RF-14 — Planilla 84, SIDUNEA y pago saldado)', () => {
  const baseContainer: ContainerRecord = {
    id: '01950000-0000-7000-8000-000000000301',
    warehouseId: '01950000-0000-7000-8000-000000000001',
    expedienteId: '01950000-0000-7000-8000-000000000100',
    siglas: 'MSKU1234567',
    merchandiseType: 'GENERAL',
    expectedSealCode: 'SEAL-001',
    physicalSealCode: 'SEAL-001',
    status: 'IN_YARD',
    customsChannel: 'GREEN',
    receivedAt: new Date('2026-12-01T00:00:00Z'),
    bolipuertosPaymentRef: 'BP-100',
    bolipuertosPaidAt: new Date('2026-12-02T00:00:00Z'),
    overFreeDaysAlertedAt: null,
    siduneaRelocatedAt: new Date('2026-12-03T00:00:00Z'),
    siduneaReference: 'SID-2026-99',
    siduneaExitPassNumber: null,
    planilla84Number: null,
    exitPassNumber: null,
    withdrawnAt: null,
    cancelledAt: null,
    cancellationReason: null,
    hasDiscrepancy: false,
    createdAt: new Date('2026-12-01T00:00:00Z'),
    updatedAt: new Date('2026-12-03T00:00:00Z'),
  };

  const buildHandler = (container: ContainerRecord | undefined, hasSettled: boolean) => {
    const repo: IContainerRepository = {
      create: vi.fn<IContainerRepository['create']>(),
      findById: vi.fn<IContainerRepository['findById']>(async () => Either.right(container)),
      findAll: vi.fn<IContainerRepository['findAll']>(),
      receiveInYard: vi.fn<IContainerRepository['receiveInYard']>(),
      confirmBolipuertosPayment: vi.fn<IContainerRepository['confirmBolipuertosPayment']>(),
      registerSiduneaRelocation: vi.fn<IContainerRepository['registerSiduneaRelocation']>(),
      hasSettledPreliquidation: vi.fn<IContainerRepository['hasSettledPreliquidation']>(async () =>
        Either.right(hasSettled),
      ),
      issueExitPass: vi.fn<IContainerRepository['issueExitPass']>(
        async (_id, p84, sidPass, exitPass) =>
          Either.right({
            ...(container ?? baseContainer),
            planilla84Number: p84,
            siduneaExitPassNumber: sidPass,
            exitPassNumber: exitPass,
            status: 'RELEASED',
          }),
      ),
      withdrawContainer: vi.fn<IContainerRepository['withdrawContainer']>(),
      cancelContainer: vi.fn<IContainerRepository['cancelContainer']>(),
      markOver21DaysAlerted: vi.fn<IContainerRepository['markOver21DaysAlerted']>(),
      markOver35DaysAsLegalAbandonment:
        vi.fn<IContainerRepository['markOver35DaysAsLegalAbandonment']>(),
      reassignExpediente: vi.fn<IContainerRepository['reassignExpediente']>(),
      getAccruedChargesData: vi.fn<IContainerRepository['getAccruedChargesData']>(),
    };

    return new IssueExitPassHandler(repo);
  };

  it('emite Pase de Salida cuando tiene relocalización SIDUNEA y preliquidación saldada', async () => {
    const handler = buildHandler(baseContainer, true);
    const res = await handler.execute(
      new IssueExitPassCommand({
        containerId: baseContainer.id,
        planilla84Number: 'P84-2026-77',
        siduneaExitPassNumber: 'SID-PS-88',
        exitPassNumber: 'PS-INT-001',
      }),
    );

    expect(res.isRight()).toBe(true);
    expect(res.getRight().status).toBe('RELEASED');
    expect(res.getRight().siduneaExitPassNumber).toBe('SID-PS-88');
    expect(res.getRight().exitPassNumber).toBe('PS-INT-001');
  });

  it('rechaza con CONTAINER_STATE_CONFLICT si la preliquidación no está saldada', async () => {
    const handler = buildHandler(baseContainer, false);
    const res = await handler.execute(
      new IssueExitPassCommand({
        containerId: baseContainer.id,
        planilla84Number: 'P84-2026-77',
        exitPassNumber: 'PS-INT-001',
      }),
    );

    expect(res.isLeft()).toBe(true);
    expect(res.getLeft().code).toBe('CONTAINER_STATE_CONFLICT');
  });

  it('rechaza con CONTAINER_LEGAL_ABANDONMENT si el contenedor está en Abandono Legal', async () => {
    const handler = buildHandler({ ...baseContainer, status: 'LEGAL_ABANDONMENT' }, true);
    const res = await handler.execute(
      new IssueExitPassCommand({
        containerId: baseContainer.id,
        planilla84Number: 'P84-2026-77',
        exitPassNumber: 'PS-INT-001',
      }),
    );

    expect(res.isLeft()).toBe(true);
    expect(res.getLeft().code).toBe('CONTAINER_LEGAL_ABANDONMENT');
  });
});
