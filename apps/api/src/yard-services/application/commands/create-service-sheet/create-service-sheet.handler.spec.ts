import { describe, expect, it, vi } from 'vitest';
import { Either } from '@core/types';
import type { IIdGenerator } from '@core/application/ports/i-id-generator.interface';
import type {
  IYardServicesRepository,
  YardServiceCatalogRecord,
} from '../../ports/i-yard-services-repository.interface';
import { CreateServiceSheetCommand } from './create-service-sheet.command';
import { CreateServiceSheetHandler } from './create-service-sheet.handler';

describe('CreateServiceSheetHandler (validación contra catálogo en BD)', () => {
  const warehouseId = '01950000-0000-7000-8000-000000000001';
  const containerId = '01950000-0000-7000-8000-000000000300';
  const activeCatalogItem: YardServiceCatalogRecord = {
    id: '01950000-0000-7000-8000-000000000201',
    warehouseId,
    code: 'SRV-POS',
    name: 'Posicionamiento para reconocimiento',
    providerType: 'OWN',
    defaultProviderName: 'FNP Patio',
    priceUsd: 85,
    isActive: true,
    createdAt: new Date('2026-12-20T00:00:00Z'),
    updatedAt: new Date('2026-12-20T00:00:00Z'),
  };

  const buildHandler = (catalogItem?: YardServiceCatalogRecord) => {
    const createServiceSheet = vi.fn<IYardServicesRepository['createServiceSheet']>(
      async (record) =>
        Either.right({
          id: record.id,
          warehouseId: record.warehouseId,
          containerId: record.containerId,
          containerSiglas: 'MSKU1234567',
          sheetNumber: 'HS-2026-0099',
          items: [
            {
              id: record.itemId,
              sheetId: record.id,
              catalogServiceId: record.catalogServiceId,
              serviceName: record.serviceName,
              providerType: record.providerType,
              providerName: record.providerName,
              quantity: record.quantity,
              unitPriceUsd: record.unitPriceUsd,
              createdAt: new Date('2026-12-20T00:00:00Z'),
            },
          ],
          totalUsd: record.quantity * record.unitPriceUsd,
          status: 'OPEN',
          signedBySeniatAt: null,
          signedByAgentAt: null,
          signedByYardAt: null,
          createdAt: new Date('2026-12-20T00:00:00Z'),
          updatedAt: new Date('2026-12-20T00:00:00Z'),
        }),
    );

    const repo: IYardServicesRepository = {
      createServiceSheet,
      syncServiceSheet: vi.fn<IYardServicesRepository['syncServiceSheet']>(),
      findContainerStatus: vi.fn<IYardServicesRepository['findContainerStatus']>(),
      findServiceSheetById: vi.fn<IYardServicesRepository['findServiceSheetById']>(),
      findAllServiceSheets: vi.fn<IYardServicesRepository['findAllServiceSheets']>(),
      signServiceSheet: vi.fn<IYardServicesRepository['signServiceSheet']>(),
      createSealingAct: vi.fn<IYardServicesRepository['createSealingAct']>(),
      listSealingActs: vi.fn<IYardServicesRepository['listSealingActs']>(),
      createCatalogItem: vi.fn<IYardServicesRepository['createCatalogItem']>(),
      updateCatalogItem: vi.fn<IYardServicesRepository['updateCatalogItem']>(),
      softDeleteCatalogItem: vi.fn<IYardServicesRepository['softDeleteCatalogItem']>(),
      findCatalogItemById: vi.fn<IYardServicesRepository['findCatalogItemById']>(async () =>
        Either.right(catalogItem),
      ),
      listCatalogItems: vi.fn<IYardServicesRepository['listCatalogItems']>(),
    };

    const idGen: IIdGenerator<string> = {
      generateId: () => '01950000-0000-7000-8000-000000000999',
    };

    return { handler: new CreateServiceSheetHandler(repo, idGen), createServiceSheet };
  };

  it('registra Hoja de Servicios usando los datos del servicio activo en catálogo', async () => {
    const { handler, createServiceSheet } = buildHandler(activeCatalogItem);
    const res = await handler.execute(
      new CreateServiceSheetCommand({
        warehouseId,
        containerId,
        catalogServiceId: activeCatalogItem.id,
        quantity: 2,
      }),
    );

    expect(res.isRight()).toBe(true);
    expect(createServiceSheet).toHaveBeenCalledWith(
      expect.objectContaining({
        catalogServiceId: activeCatalogItem.id,
        serviceName: activeCatalogItem.name,
        providerType: activeCatalogItem.providerType,
        providerName: activeCatalogItem.defaultProviderName,
        unitPriceUsd: activeCatalogItem.priceUsd,
        quantity: 2,
      }),
    );
    expect(res.getRight().items[0].catalogServiceId).toBe(activeCatalogItem.id);
  });

  it('rechaza con RESOURCE_NOT_FOUND si el servicio no existe en el catálogo', async () => {
    const { handler } = buildHandler(undefined);
    const res = await handler.execute(
      new CreateServiceSheetCommand({
        warehouseId,
        containerId,
        catalogServiceId: activeCatalogItem.id,
        quantity: 1,
      }),
    );

    expect(res.isLeft()).toBe(true);
    expect(res.getLeft().code).toBe('RESOURCE_NOT_FOUND');
  });

  it('rechaza con STATE_CONFLICT si el servicio del catálogo está inactivo', async () => {
    const { handler } = buildHandler({ ...activeCatalogItem, isActive: false });
    const res = await handler.execute(
      new CreateServiceSheetCommand({
        warehouseId,
        containerId,
        catalogServiceId: activeCatalogItem.id,
        quantity: 1,
      }),
    );

    expect(res.isLeft()).toBe(true);
    expect(res.getLeft().code).toBe('STATE_CONFLICT');
  });

  it('rechaza con STATE_CONFLICT si el servicio pertenece a otro almacén', async () => {
    const { handler } = buildHandler({
      ...activeCatalogItem,
      warehouseId: '01950000-0000-7000-8000-000000000999',
    });
    const res = await handler.execute(
      new CreateServiceSheetCommand({
        warehouseId,
        containerId,
        catalogServiceId: activeCatalogItem.id,
        quantity: 1,
      }),
    );

    expect(res.isLeft()).toBe(true);
    expect(res.getLeft().code).toBe('STATE_CONFLICT');
  });
});
