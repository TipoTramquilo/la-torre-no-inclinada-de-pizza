import { describe, expect, it, vi } from 'vitest';
import { Either } from '@core/types';
import type { HaulageRecord, IHaulageRepository } from '../../ports/i-haulage-repository.interface';
import { AdvanceHaulageMilestoneCommand } from './advance-haulage-milestone.command';
import { AdvanceHaulageMilestoneHandler } from './advance-haulage-milestone.handler';

describe('AdvanceHaulageMilestoneHandler (RF-17)', () => {
  const scheduledHaulage: HaulageRecord = {
    id: '01950000-0000-7000-8000-000000000400',
    warehouseId: '01950000-0000-7000-8000-000000000001',
    containerId: '01950000-0000-7000-8000-000000000300',
    containerSiglas: 'MSKU1234567',
    carrierType: 'THIRD_PARTY',
    carrierName: 'Transporte La Guaira C.A.',
    truckPlate: 'A12BC34',
    driverName: 'Carlos Pérez',
    origin: 'BOLIPUERTOS',
    scheduledAt: new Date('2026-12-20T00:00:00Z'),
    agreedCostUsd: 280,
    status: 'SCHEDULED',
    departedAt: null,
    loadedAt: null,
    returningAt: null,
    arrivedAtYardAt: null,
    createdAt: new Date('2026-12-20T00:00:00Z'),
    updatedAt: new Date('2026-12-20T00:00:00Z'),
  };

  const buildHandler = (haulage?: HaulageRecord) => {
    const repo: IHaulageRepository = {
      create: vi.fn<IHaulageRepository['create']>(),
      findById: vi.fn<IHaulageRepository['findById']>(async () => Either.right(haulage)),
      findAll: vi.fn<IHaulageRepository['findAll']>(),
      advanceMilestone: vi.fn<IHaulageRepository['advanceMilestone']>(async (_id, milestone) =>
        Either.right({
          ...(haulage ?? scheduledHaulage),
          status: milestone,
          departedAt: new Date(),
        }),
      ),
      getSettlementSummary: vi.fn<IHaulageRepository['getSettlementSummary']>(),
    };
    return new AdvanceHaulageMilestoneHandler(repo);
  };

  it('avanza de SCHEDULED a DEPARTED correctamente', async () => {
    const handler = buildHandler(scheduledHaulage);
    const res = await handler.execute(
      new AdvanceHaulageMilestoneCommand({
        haulageId: scheduledHaulage.id,
        milestone: 'DEPARTED',
      }),
    );

    expect(res.isRight()).toBe(true);
    expect(res.getRight().status).toBe('DEPARTED');
  });

  it('rechaza saltar hitos (SCHEDULED -> RETURNING) con STATE_CONFLICT', async () => {
    const handler = buildHandler(scheduledHaulage);
    const res = await handler.execute(
      new AdvanceHaulageMilestoneCommand({
        haulageId: scheduledHaulage.id,
        milestone: 'RETURNING',
      }),
    );

    expect(res.isLeft()).toBe(true);
    expect(res.getLeft().code).toBe('STATE_CONFLICT');
  });
});
