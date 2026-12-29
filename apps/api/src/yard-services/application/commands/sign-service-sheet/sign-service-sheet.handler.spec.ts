import { describe, expect, it, vi } from 'vitest';
import { Either } from '@core/types';
import type {
  IYardServicesRepository,
  ServiceSheetRecord,
} from '../../ports/i-yard-services-repository.interface';
import { SignServiceSheetCommand } from './sign-service-sheet.command';
import { SignServiceSheetHandler } from './sign-service-sheet.handler';

describe('SignServiceSheetHandler (ISO 9001 — 3 firmas)', () => {
  const openSheet: ServiceSheetRecord = {
    id: '01950000-0000-7000-8000-000000000500',
    warehouseId: '01950000-0000-7000-8000-000000000001',
    containerId: '01950000-0000-7000-8000-000000000300',
    containerSiglas: 'MSKU1234567',
    sheetNumber: 'HS-2026-0001',
    items: [
      {
        id: '01950000-0000-7000-8000-000000000501',
        sheetId: '01950000-0000-7000-8000-000000000500',
        catalogServiceId: '01950000-0000-7000-8000-000000000201',
        serviceName: 'Vaciado y Reconocimiento',
        providerType: 'OWN',
        providerName: 'Cuadrilla Patio AGD',
        quantity: 1,
        unitPriceUsd: 180,
        createdAt: new Date('2026-12-20T00:00:00Z'),
      },
    ],
    totalUsd: 180,
    status: 'OPEN',
    signedBySeniatAt: null,
    signedByAgentAt: null,
    signedByYardAt: null,
    createdAt: new Date('2026-12-20T00:00:00Z'),
    updatedAt: new Date('2026-12-20T00:00:00Z'),
  };

  const buildHandler = (sheet?: ServiceSheetRecord) => {
    const repo: IYardServicesRepository = {
      createServiceSheet: vi.fn<IYardServicesRepository['createServiceSheet']>(),
      syncServiceSheet: vi.fn<IYardServicesRepository['syncServiceSheet']>(),
      findContainerStatus: vi.fn<IYardServicesRepository['findContainerStatus']>(),
      findServiceSheetById: vi.fn<IYardServicesRepository['findServiceSheetById']>(async () =>
        Either.right(sheet),
      ),
      findAllServiceSheets: vi.fn<IYardServicesRepository['findAllServiceSheets']>(),
      signServiceSheet: vi.fn<IYardServicesRepository['signServiceSheet']>(async () =>
        Either.right({
          ...(sheet ?? openSheet),
          status: 'PARTIALLY_SIGNED',
          signedBySeniatAt: new Date(),
        }),
      ),
      createSealingAct: vi.fn<IYardServicesRepository['createSealingAct']>(),
      listSealingActs: vi.fn<IYardServicesRepository['listSealingActs']>(),
      createCatalogItem: vi.fn<IYardServicesRepository['createCatalogItem']>(),
      updateCatalogItem: vi.fn<IYardServicesRepository['updateCatalogItem']>(),
      softDeleteCatalogItem: vi.fn<IYardServicesRepository['softDeleteCatalogItem']>(),
      findCatalogItemById: vi.fn<IYardServicesRepository['findCatalogItemById']>(),
      listCatalogItems: vi.fn<IYardServicesRepository['listCatalogItems']>(),
    };
    return new SignServiceSheetHandler(repo);
  };

  it('registra firma de SENIAT en una Hoja de Servicios abierta', async () => {
    const handler = buildHandler(openSheet);
    const res = await handler.execute(
      new SignServiceSheetCommand({ sheetId: openSheet.id, signatureRole: 'SENIAT' }),
    );

    expect(res.isRight()).toBe(true);
    expect(res.getRight().status).toBe('PARTIALLY_SIGNED');
    expect(res.getRight().signedBySeniatAt).not.toBeNull();
  });

  it('rechaza con STATE_CONFLICT si la hoja ya tiene las 3 firmas completas', async () => {
    const handler = buildHandler({ ...openSheet, status: 'SIGNED' });
    const res = await handler.execute(
      new SignServiceSheetCommand({ sheetId: openSheet.id, signatureRole: 'YARD_SUPERVISOR' }),
    );

    expect(res.isLeft()).toBe(true);
    expect(res.getLeft().code).toBe('STATE_CONFLICT');
  });
});
