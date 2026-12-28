import { describe, expect, it, vi } from 'vitest';
import { Either } from '@core/types';
import type {
  IPreliquidationRepository,
  PreliquidationRecord,
} from '../../ports/i-preliquidation-repository.interface';
import { CancelPreliquidationCommand } from './cancel-preliquidation.command';
import { CancelPreliquidationHandler } from './cancel-preliquidation.handler';

describe('CancelPreliquidationHandler (RF-26 — Anulación auditada)', () => {
  const issuedPreliq: PreliquidationRecord = {
    id: '01950000-0000-7000-8000-000000000601',
    warehouseId: '01950000-0000-7000-8000-000000000001',
    containerId: '01950000-0000-7000-8000-000000000300',
    containerSiglas: 'MSKU1234567',
    correlative: 'PRE-2026-0009',
    storageUsd: 400,
    extraStorageUsd: 0,
    servicesUsd: 100,
    bolipuertosUsd: 0,
    discountUsd: 0,
    totalUsd: 500,
    exchangeRateBcv: 52.5,
    exchangeRateDate: '2026-12-20',
    totalVes: 26250,
    status: 'ISSUED',
    paymentReference: null,
    settledAt: null,
    cancelledAt: null,
    cancellationReason: null,
    createdAt: new Date('2026-12-20T00:00:00Z'),
    updatedAt: new Date('2026-12-20T00:00:00Z'),
  };

  const buildHandler = (record?: PreliquidationRecord) => {
    const repo: IPreliquidationRepository = {
      create: vi.fn<IPreliquidationRepository['create']>(),
      findContainerStatus: vi.fn<IPreliquidationRepository['findContainerStatus']>(),
      findById: vi.fn<IPreliquidationRepository['findById']>(async () => Either.right(record)),
      findAll: vi.fn<IPreliquidationRepository['findAll']>(),
      markSettled: vi.fn<IPreliquidationRepository['markSettled']>(),
      markCancelled: vi.fn<IPreliquidationRepository['markCancelled']>(async (_id, reason) =>
        Either.right({
          ...(record ?? issuedPreliq),
          status: 'CANCELLED',
          cancelledAt: new Date(),
          cancellationReason: reason,
        }),
      ),
      createTariffRate: vi.fn<IPreliquidationRepository['createTariffRate']>(),
      updateTariffRate: vi.fn<IPreliquidationRepository['updateTariffRate']>(),
      findTariffRateById: vi.fn<IPreliquidationRepository['findTariffRateById']>(),
      softDeleteTariffRate: vi.fn<IPreliquidationRepository['softDeleteTariffRate']>(),
      listTariffRates: vi.fn<IPreliquidationRepository['listTariffRates']>(),
      getProjectedBalanceSummary: vi.fn<IPreliquidationRepository['getProjectedBalanceSummary']>(),
    };

    return new CancelPreliquidationHandler(repo);
  };

  it('anula una preliquidación emitida registrando el motivo', async () => {
    const handler = buildHandler(issuedPreliq);
    const res = await handler.execute(
      new CancelPreliquidationCommand({
        preliquidationId: issuedPreliq.id,
        reason: 'Corrección de descuento autorizado',
      }),
    );

    expect(res.isRight()).toBe(true);
    expect(res.getRight().status).toBe('CANCELLED');
    expect(res.getRight().cancellationReason).toBe('Corrección de descuento autorizado');
  });

  it('rechaza con STATE_CONFLICT si la preliquidación ya está saldada', async () => {
    const handler = buildHandler({ ...issuedPreliq, status: 'SETTLED' });
    const res = await handler.execute(
      new CancelPreliquidationCommand({
        preliquidationId: issuedPreliq.id,
        reason: 'Intento inválido',
      }),
    );

    expect(res.isLeft()).toBe(true);
    expect(res.getLeft().code).toBe('STATE_CONFLICT');
  });
});
