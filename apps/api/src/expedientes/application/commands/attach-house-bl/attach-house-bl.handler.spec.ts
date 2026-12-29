import { describe, expect, it, vi } from 'vitest';
import { Either } from '@core/types';
import type { IIdGenerator } from '@core/application/ports/i-id-generator.interface';
import type {
  ExpedienteRecord,
  IExpedienteRepository,
} from '../../ports/i-expediente-repository.interface';
import { AttachHouseBlCommand } from './attach-house-bl.command';
import { AttachHouseBlHandler } from './attach-house-bl.handler';

describe('AttachHouseBlHandler (RF-05)', () => {
  const baseExpediente: ExpedienteRecord = {
    id: '01950000-0000-7000-8000-000000000100',
    warehouseId: '01950000-0000-7000-8000-000000000001',
    correlative: 'EXP-2026-0001',
    masterBl: 'MSCU12345678',
    vesselName: 'MSC ANNA',
    voyageNumber: 'V420',
    shippingLine: 'MSC',
    entryModality: 'VESSEL_SIDE',
    cargoType: 'CONSOLIDATED',
    customsAgentId: null,
    consigneeName: 'Consolidado Varios',
    seniatRequestNumber: null,
    status: 'OPEN',
    houseBlsCount: 0,
    createdAt: new Date('2026-12-20T00:00:00Z'),
    updatedAt: new Date('2026-12-20T00:00:00Z'),
  };

  const buildHandler = (expediente?: ExpedienteRecord) => {
    const repo: IExpedienteRepository = {
      create: vi.fn<IExpedienteRepository['create']>(),
      findById: vi.fn<IExpedienteRepository['findById']>(async () => Either.right(expediente)),
      findAll: vi.fn<IExpedienteRepository['findAll']>(),
      findHouseBlsByExpedienteId: vi.fn<IExpedienteRepository['findHouseBlsByExpedienteId']>(),
      attachHouseBl: vi.fn<IExpedienteRepository['attachHouseBl']>(async (rec) =>
        Either.right({ ...rec, createdAt: new Date('2026-12-20T01:00:00Z') }),
      ),
      updateSeniatRequest: vi.fn<IExpedienteRepository['updateSeniatRequest']>(),
      updateBatchSeniatRequest: vi.fn<IExpedienteRepository['updateBatchSeniatRequest']>(),
      updateEntryModality: vi.fn<IExpedienteRepository['updateEntryModality']>(),
      findConsolidatedGroups: vi.fn<IExpedienteRepository['findConsolidatedGroups']>(),
      findConsolidatedContainers: vi.fn<IExpedienteRepository['findConsolidatedContainers']>(),
    };
    const idGen: IIdGenerator<string> = {
      generateId: vi.fn<() => string>(() => '01950000-0000-7000-8000-000000000200'),
    };
    return new AttachHouseBlHandler(repo, idGen);
  };

  it('adjunta House BL cuando el expediente es carga CONSOLIDATED', async () => {
    const handler = buildHandler(baseExpediente);
    const res = await handler.execute(
      new AttachHouseBlCommand({
        expedienteId: baseExpediente.id,
        houseBlNumber: 'hbl-001',
        consigneeName: 'Importadora Caracas C.A.',
        description: 'Repuestos industriales',
      }),
    );

    expect(res.isRight()).toBe(true);
    expect(res.getRight().houseBlNumber).toBe('HBL-001');
  });

  it('rechaza con CONFLICT cuando el expediente es carga FULL', async () => {
    const handler = buildHandler({ ...baseExpediente, cargoType: 'FULL' });
    const res = await handler.execute(
      new AttachHouseBlCommand({
        expedienteId: baseExpediente.id,
        houseBlNumber: 'HBL-002',
        consigneeName: 'Importadora Caracas C.A.',
        description: null,
      }),
    );

    expect(res.isLeft()).toBe(true);
    expect(res.getLeft().code).toBe('STATE_CONFLICT');
  });

  it('retorna RESOURCE_NOT_FOUND cuando el expediente no existe', async () => {
    const handler = buildHandler(undefined);
    const res = await handler.execute(
      new AttachHouseBlCommand({
        expedienteId: baseExpediente.id,
        houseBlNumber: 'HBL-003',
        consigneeName: 'Importadora Caracas C.A.',
        description: null,
      }),
    );

    expect(res.isLeft()).toBe(true);
    expect(res.getLeft().code).toBe('RESOURCE_NOT_FOUND');
  });
});
