import { describe, expect, it, vi } from 'vitest';
import { Either } from '@core/types';
import type { IIdGenerator } from '@core/application/ports/i-id-generator.interface';
import type { IExchangeRateProvider } from '../../../../exchange-rate/application/ports/i-exchange-rate-provider.interface';
import type {
  CreatePreliquidationRecord,
  IPreliquidationRepository,
  PreliquidationRecord,
} from '../../ports/i-preliquidation-repository.interface';
import { GeneratePreliquidationCommand } from './generate-preliquidation.command';
import { GeneratePreliquidationHandler } from './generate-preliquidation.handler';

describe('GeneratePreliquidationHandler (RF-26 — Bs/USD con tasa BCV)', () => {
  const buildHandler = () => {
    const createMock = vi.fn<
      (rec: CreatePreliquidationRecord) => Promise<Either<never, PreliquidationRecord>>
    >(async (rec) =>
      Either.right({
        ...rec,
        containerSiglas: 'MSKU1234567',
        correlative: 'PRE-2026-0001',
        status: 'ISSUED',
        paymentReference: null,
        settledAt: null,
        cancelledAt: null,
        cancellationReason: null,
        createdAt: new Date('2026-12-20T00:00:00Z'),
        updatedAt: new Date('2026-12-20T00:00:00Z'),
      }),
    );

    const repo: IPreliquidationRepository = {
      create: createMock as unknown as IPreliquidationRepository['create'],
      findContainerStatus: vi.fn<IPreliquidationRepository['findContainerStatus']>(async () =>
        Either.right('IN_YARD'),
      ),
      findById: vi.fn<IPreliquidationRepository['findById']>(),
      findAll: vi.fn<IPreliquidationRepository['findAll']>(),
      markSettled: vi.fn<IPreliquidationRepository['markSettled']>(),
      markCancelled: vi.fn<IPreliquidationRepository['markCancelled']>(),
      createTariffRate: vi.fn<IPreliquidationRepository['createTariffRate']>(),
      updateTariffRate: vi.fn<IPreliquidationRepository['updateTariffRate']>(),
      findTariffRateById: vi.fn<IPreliquidationRepository['findTariffRateById']>(),
      softDeleteTariffRate: vi.fn<IPreliquidationRepository['softDeleteTariffRate']>(),
      listTariffRates: vi.fn<IPreliquidationRepository['listTariffRates']>(),
      getProjectedBalanceSummary: vi.fn<IPreliquidationRepository['getProjectedBalanceSummary']>(),
    };

    const rateProvider: IExchangeRateProvider = {
      getCurrent: vi.fn<IExchangeRateProvider['getCurrent']>(async () =>
        Either.right({ rate: 52.5, date: '2026-12-20' }),
      ),
    };

    const idGen: IIdGenerator<string> = {
      generateId: vi.fn<() => string>(() => '01950000-0000-7000-8000-000000000600'),
    };

    return new GeneratePreliquidationHandler(repo, rateProvider, idGen);
  };

  it('calcula totalUsd y equivalente totalVes usando la tasa oficial BCV', async () => {
    const handler = buildHandler();
    const res = await handler.execute(
      new GeneratePreliquidationCommand({
        warehouseId: '01950000-0000-7000-8000-000000000001',
        containerId: '01950000-0000-7000-8000-000000000300',
        storageUsd: 400,
        extraStorageUsd: 120,
        servicesUsd: 180,
        bolipuertosUsd: 50,
        discountUsd: 50,
      }),
    );

    expect(res.isRight()).toBe(true);
    expect(res.getRight().totalUsd).toBe(700);
    expect(res.getRight().exchangeRateBcv).toBe(52.5);
    expect(res.getRight().totalVes).toBe(36750);
  });

  it('rechaza con VALIDATION_FAILED si el descuento supera el subtotal', async () => {
    const handler = buildHandler();
    const res = await handler.execute(
      new GeneratePreliquidationCommand({
        warehouseId: '01950000-0000-7000-8000-000000000001',
        containerId: '01950000-0000-7000-8000-000000000300',
        storageUsd: 100,
        extraStorageUsd: 0,
        servicesUsd: 0,
        bolipuertosUsd: 0,
        discountUsd: 150,
      }),
    );

    expect(res.isLeft()).toBe(true);
    expect(res.getLeft().code).toBe('VALIDATION_FAILED');
  });
});
