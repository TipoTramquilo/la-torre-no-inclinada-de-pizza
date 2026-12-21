import { describe, expect, it, vi } from 'vitest';
import { Either } from '@core/types';
import type { IIdGenerator } from '@core/application/ports/i-id-generator.interface';
import type {
  ContainerRecord,
  IContainerRepository,
  ReceiveContainerInput,
} from '../../ports/i-container-repository.interface';
import { ReceiveContainerInYardCommand } from './receive-container-in-yard.command';
import { ReceiveContainerInYardHandler } from './receive-container-in-yard.handler';

describe('ReceiveContainerInYardHandler (RF-08 / RF-09)', () => {
  const pendingContainer: ContainerRecord = {
    id: '01950000-0000-7000-8000-000000000300',
    warehouseId: '01950000-0000-7000-8000-000000000001',
    expedienteId: '01950000-0000-7000-8000-000000000100',
    siglas: 'MSKU1234567',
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
    createdAt: new Date('2026-12-20T00:00:00Z'),
    updatedAt: new Date('2026-12-20T00:00:00Z'),
  };

  const buildHandler = (container?: ContainerRecord) => {
    const receiveMock = vi.fn<
      (input: ReceiveContainerInput) => Promise<Either<never, ContainerRecord>>
    >(async (input) =>
      Either.right({
        ...(container ?? pendingContainer),
        physicalSealCode: input.observedSealCode,
        status: 'IN_YARD',
        receivedAt: new Date(),
        hasDiscrepancy: Boolean(input.discrepancy),
      }),
    );

    const repo: IContainerRepository = {
      create: vi.fn<IContainerRepository['create']>(),
      findById: vi.fn<IContainerRepository['findById']>(async () => Either.right(container)),
      findAll: vi.fn<IContainerRepository['findAll']>(),
      receiveInYard: receiveMock as unknown as IContainerRepository['receiveInYard'],
      registerSiduneaRelocation: vi.fn<IContainerRepository['registerSiduneaRelocation']>(),
      hasSettledPreliquidation: vi.fn<IContainerRepository['hasSettledPreliquidation']>(),
      issueExitPass: vi.fn<IContainerRepository['issueExitPass']>(),
      confirmBolipuertosPayment: vi.fn<IContainerRepository['confirmBolipuertosPayment']>(),
      withdrawContainer: vi.fn<IContainerRepository['withdrawContainer']>(),
      cancelContainer: vi.fn<IContainerRepository['cancelContainer']>(),
      markOver21DaysAlerted: vi.fn<IContainerRepository['markOver21DaysAlerted']>(),
      markOver35DaysAsLegalAbandonment:
        vi.fn<IContainerRepository['markOver35DaysAsLegalAbandonment']>(),
      reassignExpediente: vi.fn<IContainerRepository['reassignExpediente']>(),
      getAccruedChargesData: vi.fn<IContainerRepository['getAccruedChargesData']>(),
    };

    const idGen: IIdGenerator<string> = {
      generateId: vi.fn<() => string>(() => '01950000-0000-7000-8000-000000000399'),
    };

    return { handler: new ReceiveContainerInYardHandler(repo, idGen), receiveMock };
  };

  it('registra ingreso a patio y genera discrepancia cuando el precinto físico no coincide con el BL', async () => {
    const { handler, receiveMock } = buildHandler(pendingContainer);

    const res = await handler.execute(
      new ReceiveContainerInYardCommand({
        containerId: pendingContainer.id,
        observedSiglas: 'MSKU1234567',
        observedSealCode: 'SEAL-999-BROKEN',
        notes: 'Precinto sustituido en puerto',
      }),
    );

    expect(res.isRight()).toBe(true);
    expect(res.getRight().status).toBe('IN_YARD');
    expect(res.getRight().hasDiscrepancy).toBe(true);
    expect(receiveMock).toHaveBeenCalledTimes(1);
    expect(receiveMock.mock.calls[0][0].discrepancy?.expectedSealCode).toBe('SEAL-001');
  });

  it('retorna CONTAINER_STATE_CONFLICT si el contenedor ya fue recibido en patio', async () => {
    const { handler } = buildHandler({ ...pendingContainer, status: 'IN_YARD' });

    const res = await handler.execute(
      new ReceiveContainerInYardCommand({
        containerId: pendingContainer.id,
        observedSiglas: 'MSKU1234567',
        observedSealCode: 'SEAL-001',
        notes: null,
      }),
    );

    expect(res.isLeft()).toBe(true);
    expect(res.getLeft().code).toBe('CONTAINER_STATE_CONFLICT');
  });
});
