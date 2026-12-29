import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import { DatabaseType, ERROR_TOKENS } from '@core/errors';
import type { ErrorData, IDatabaseErrorContext, IInfrastructureErrorMapper } from '@core/errors';
import type { ServiceProviderType, ServiceSheetStatus, SignatureRole } from '@almacen/contracts';
import { PostgresClient } from '../../../database/infrastructure/postgres/client/postgres.client';
import { ShortTtlCache } from '@core/infrastructure/cache/short-ttl-cache';
import type {
  CreateSealingActRecord,
  CreateServiceSheetRecord,
  CreateYardServiceCatalogRecord,
  IYardServicesRepository,
  ListServiceSheetsFilter,
  SealingActRecord,
  ServiceSheetRecord,
  ServiceSheetsPageResult,
  SyncServiceSheetRecord,
  UpdateYardServiceCatalogRecord,
  YardServiceCatalogRecord,
} from '../../application/ports/i-yard-services-repository.interface';
import {
  buildCountServiceSheetsSummaryQuery,
  buildFindAllServiceSheetsQuery,
  YARD_SERVICES_SQL,
} from './constants/yard-services.postgres-constants';

interface ServiceSheetItemRow {
  id: string;
  sheet_id: string;
  catalog_service_id: string | null;
  service_name: string;
  provider_type: ServiceProviderType;
  provider_name: string;
  quantity: number;
  unit_price_usd: number;
  created_at: string | Date;
}

interface ServiceSheetRow {
  id: string;
  warehouse_id: string;
  container_id: string;
  container_siglas: string;
  sheet_number: string;
  items: ServiceSheetItemRow[];
  total_usd: number;
  status: ServiceSheetStatus;
  signed_by_seniat_at: Date | null;
  signed_by_agent_at: Date | null;
  signed_by_yard_at: Date | null;
  signed_attachment_id?: string | null;
  created_at: Date;
  updated_at: Date;
}

interface SealingActRow {
  id: string;
  warehouse_id: string;
  container_id: string;
  previous_seal_code: string;
  new_seal_code: string;
  reason: string;
  issued_at: Date;
}

function mapSheetRow(row: ServiceSheetRow): ServiceSheetRecord {
  const rawItems = Array.isArray(row.items) ? row.items : [];
  return {
    id: row.id,
    warehouseId: row.warehouse_id,
    containerId: row.container_id,
    containerSiglas: row.container_siglas,
    sheetNumber: row.sheet_number,
    items: rawItems.map((i) => ({
      id: i.id,
      sheetId: i.sheet_id,
      catalogServiceId: i.catalog_service_id,
      serviceName: i.service_name,
      providerType: i.provider_type,
      providerName: i.provider_name,
      quantity: i.quantity,
      unitPriceUsd: i.unit_price_usd,
      createdAt: new Date(i.created_at),
    })),
    totalUsd: row.total_usd ?? 0,
    status: row.status,
    signedBySeniatAt: row.signed_by_seniat_at ? new Date(row.signed_by_seniat_at) : null,
    signedByAgentAt: row.signed_by_agent_at ? new Date(row.signed_by_agent_at) : null,
    signedByYardAt: row.signed_by_yard_at ? new Date(row.signed_by_yard_at) : null,
    signedAttachmentId: row.signed_attachment_id ?? null,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

@Injectable()
export class PostgresYardServicesRepository implements IYardServicesRepository {
  private readonly summaryCache = new ShortTtlCache<{
    total: number;
    pending: number;
    signed: number;
    totalUsd: number;
  }>();

  public constructor(
    private readonly db: PostgresClient,
    @Inject(ERROR_TOKENS.MAPPERS.POSTGRES)
    private readonly pgErrorMapper: IInfrastructureErrorMapper<unknown, IDatabaseErrorContext>,
  ) {}

  public createServiceSheet(
    record: CreateServiceSheetRecord,
  ): Promise<Either<ErrorData, ServiceSheetRecord>> {
    return Either.tryCatchAsync(
      () =>
        this.db.transaction(async (client) => {
          const existing = await client.query<{ id: string }>(
            YARD_SERVICES_SQL.FIND_OPEN_SHEET_FOR_CONTAINER,
            [record.containerId],
          );
          let sheetId: string;
          if (existing.rows[0]) {
            sheetId = existing.rows[0].id;
            await client.query(YARD_SERVICES_SQL.TOUCH_SHEET, [sheetId]);
          } else {
            const created = await client.query<{ id: string }>(
              YARD_SERVICES_SQL.INSERT_SHEET_HEADER,
              [record.id, record.warehouseId, record.containerId],
            );
            sheetId = created.rows[0].id;
          }

          const existingItem = await client.query<{ id: string }>(
            YARD_SERVICES_SQL.FIND_SHEET_ITEM_BY_CATALOG,
            [sheetId, record.catalogServiceId],
          );
          if (existingItem.rows.length === 0) {
            await client.query(YARD_SERVICES_SQL.INSERT_SHEET_ITEM, [
              record.itemId,
              sheetId,
              record.catalogServiceId,
              record.serviceName,
              record.providerType,
              record.providerName,
              1,
              record.unitPriceUsd,
            ]);
          }

          const loaded = await client.query<ServiceSheetRow>(YARD_SERVICES_SQL.FIND_SHEET_BY_ID, [
            sheetId,
          ]);
          this.summaryCache.clear();
          return mapSheetRow(loaded.rows[0]);
        }),
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('createServiceSheet')),
    );
  }

  public syncServiceSheet(
    record: SyncServiceSheetRecord,
  ): Promise<Either<ErrorData, ServiceSheetRecord | null>> {
    return Either.tryCatchAsync(
      () =>
        this.db.transaction(async (client) => {
          const existing = await client.query<{ id: string }>(
            YARD_SERVICES_SQL.FIND_OPEN_SHEET_FOR_CONTAINER,
            [record.containerId],
          );

          if (record.items.length === 0) {
            if (existing.rows[0]) {
              await client.query(YARD_SERVICES_SQL.DELETE_OPEN_SHEET_BY_ID, [existing.rows[0].id]);
              this.summaryCache.clear();
            }
            return null;
          }

          let sheetId: string;
          if (existing.rows[0]) {
            sheetId = existing.rows[0].id;
            await client.query(YARD_SERVICES_SQL.TOUCH_SHEET, [sheetId]);
          } else {
            const created = await client.query<{ id: string }>(
              YARD_SERVICES_SQL.INSERT_SHEET_HEADER,
              [record.id, record.warehouseId, record.containerId],
            );
            sheetId = created.rows[0].id;
          }

          const keepIds = record.items.map((i) => i.catalogServiceId);
          await client.query(YARD_SERVICES_SQL.DELETE_UNSELECTED_SHEET_ITEMS, [sheetId, keepIds]);

          for (const item of record.items) {
            // oxlint-disable-next-line eslint/no-await-in-loop
            const existingItem = await client.query<{ id: string }>(
              YARD_SERVICES_SQL.FIND_SHEET_ITEM_BY_CATALOG,
              [sheetId, item.catalogServiceId],
            );
            if (existingItem.rows.length === 0) {
              // oxlint-disable-next-line eslint/no-await-in-loop
              await client.query(YARD_SERVICES_SQL.INSERT_SHEET_ITEM, [
                item.itemId,
                sheetId,
                item.catalogServiceId,
                item.serviceName,
                item.providerType,
                item.providerName,
                1,
                item.unitPriceUsd,
              ]);
            }
          }

          const loaded = await client.query<ServiceSheetRow>(YARD_SERVICES_SQL.FIND_SHEET_BY_ID, [
            sheetId,
          ]);
          this.summaryCache.clear();
          return mapSheetRow(loaded.rows[0]);
        }),
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('syncServiceSheet')),
    );
  }

  public findContainerStatus(containerId: string): Promise<Either<ErrorData, string | undefined>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<{ status: string }>(
          YARD_SERVICES_SQL.FIND_CONTAINER_STATUS,
          [containerId],
        );
        return res.rows[0]?.status;
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('findContainerStatus')),
    );
  }

  public findServiceSheetById(
    id: string,
  ): Promise<Either<ErrorData, ServiceSheetRecord | undefined>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<ServiceSheetRow>(YARD_SERVICES_SQL.FIND_SHEET_BY_ID, [id]);
        return res.rows[0] ? mapSheetRow(res.rows[0]) : undefined;
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('findServiceSheetById')),
    );
  }

  public findAllServiceSheets(
    filter: ListServiceSheetsFilter,
  ): Promise<Either<ErrorData, ServiceSheetsPageResult>> {
    return Either.tryCatchAsync(
      async () => {
        const limit = Math.min(Math.max(filter.limit ?? 20, 1), 100);
        const includeSummary = !filter.cursor;
        const summaryCacheKey =
          includeSummary && !filter.status && !filter.search ? (filter.warehouseId ?? '') : null;
        const cachedSummary =
          summaryCacheKey !== null ? this.summaryCache.get(summaryCacheKey) : undefined;

        const rowsQuery = buildFindAllServiceSheetsQuery({ ...filter, limit: limit + 1 });
        const summaryQuery =
          includeSummary && !cachedSummary ? buildCountServiceSheetsSummaryQuery(filter) : null;

        const [pageRes, summaryRes] = await Promise.all([
          this.db.query<ServiceSheetRow>(rowsQuery.sql, rowsQuery.params),
          summaryQuery
            ? this.db.query<{
                total: number;
                pending: number;
                signed: number;
                total_usd: number;
              }>(summaryQuery.sql, summaryQuery.params)
            : Promise.resolve(null),
        ]);

        const hasMore = pageRes.rows.length > limit;
        const pageRows = hasMore ? pageRes.rows.slice(0, limit) : pageRes.rows;
        const items = pageRows.map(mapSheetRow);
        const nextCursor = hasMore ? (items.at(-1)?.id ?? null) : null;
        const s = summaryRes?.rows[0];
        const summary =
          cachedSummary ??
          (includeSummary
            ? {
                total: s?.total ?? 0,
                pending: s?.pending ?? 0,
                signed: s?.signed ?? 0,
                totalUsd: s?.total_usd ?? 0,
              }
            : undefined);

        if (summaryCacheKey !== null && summary && !cachedSummary) {
          this.summaryCache.set(summaryCacheKey, summary);
        }

        return {
          items,
          nextCursor,
          hasMore,
          limit,
          ...(summary ? { summary } : {}),
        };
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('findAllServiceSheets')),
    );
  }

  public signServiceSheet(
    sheetId: string,
    role: SignatureRole,
  ): Promise<Either<ErrorData, ServiceSheetRecord>> {
    return Either.tryCatchAsync(
      async () => {
        await this.db.query<{ id: string }>(YARD_SERVICES_SQL.SIGN_SHEET, [sheetId, role]);
        const loaded = await this.db.query<ServiceSheetRow>(YARD_SERVICES_SQL.FIND_SHEET_BY_ID, [
          sheetId,
        ]);
        this.summaryCache.clear();
        return mapSheetRow(loaded.rows[0]);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('signServiceSheet')),
    );
  }

  public createSealingAct(
    record: CreateSealingActRecord,
  ): Promise<Either<ErrorData, SealingActRecord>> {
    return Either.tryCatchAsync(
      () =>
        this.db.transaction(async (client) => {
          const res = await client.query<SealingActRow>(YARD_SERVICES_SQL.INSERT_SEALING_ACT, [
            record.id,
            record.warehouseId,
            record.containerId,
            record.previousSealCode,
            record.newSealCode,
            record.reason,
          ]);
          await client.query(YARD_SERVICES_SQL.UPDATE_CONTAINER_SEAL, [
            record.containerId,
            record.newSealCode,
          ]);
          const row = res.rows[0];
          return {
            id: row.id,
            warehouseId: row.warehouse_id,
            containerId: row.container_id,
            previousSealCode: row.previous_seal_code,
            newSealCode: row.new_seal_code,
            reason: row.reason,
            issuedAt: new Date(row.issued_at),
          };
        }),
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('createSealingAct')),
    );
  }

  public listSealingActs(warehouseId?: string): Promise<Either<ErrorData, SealingActRecord[]>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<SealingActRow & { container_siglas: string }>(
          YARD_SERVICES_SQL.LIST_SEALING_ACTS,
          [warehouseId ?? null],
        );
        return res.rows.map((row) => ({
          id: row.id,
          warehouseId: row.warehouse_id,
          containerId: row.container_id,
          containerSiglas: row.container_siglas,
          previousSealCode: row.previous_seal_code,
          newSealCode: row.new_seal_code,
          reason: row.reason,
          issuedAt: new Date(row.issued_at),
        }));
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('listSealingActs')),
    );
  }

  public createCatalogItem(
    record: CreateYardServiceCatalogRecord,
  ): Promise<Either<ErrorData, YardServiceCatalogRecord>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<{
          id: string;
          warehouse_id: string;
          code: string;
          name: string;
          provider_type: ServiceProviderType;
          default_provider_name: string;
          price_usd: number;
          is_active: boolean;
          created_at: Date;
          updated_at: Date;
        }>(YARD_SERVICES_SQL.INSERT_CATALOG_ITEM, [
          record.id,
          record.warehouseId,
          record.code,
          record.name,
          record.providerType,
          record.defaultProviderName,
          record.priceUsd,
        ]);
        const r = res.rows[0];
        return {
          id: r.id,
          warehouseId: r.warehouse_id,
          code: r.code,
          name: r.name,
          providerType: r.provider_type,
          defaultProviderName: r.default_provider_name,
          priceUsd: r.price_usd,
          isActive: r.is_active,
          createdAt: new Date(r.created_at),
          updatedAt: new Date(r.updated_at),
        };
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('createCatalogItem')),
    );
  }

  public updateCatalogItem(
    record: UpdateYardServiceCatalogRecord,
  ): Promise<Either<ErrorData, YardServiceCatalogRecord | undefined>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<{
          id: string;
          warehouse_id: string;
          code: string;
          name: string;
          provider_type: ServiceProviderType;
          default_provider_name: string;
          price_usd: number;
          is_active: boolean;
          created_at: Date;
          updated_at: Date;
        }>(YARD_SERVICES_SQL.UPDATE_CATALOG_ITEM, [
          record.id,
          record.code ?? null,
          record.name ?? null,
          record.providerType ?? null,
          record.defaultProviderName ?? null,
          record.priceUsd ?? null,
          record.isActive ?? null,
        ]);
        const r = res.rows[0];
        if (!r) return undefined;
        return {
          id: r.id,
          warehouseId: r.warehouse_id,
          code: r.code,
          name: r.name,
          providerType: r.provider_type,
          defaultProviderName: r.default_provider_name,
          priceUsd: r.price_usd,
          isActive: r.is_active,
          createdAt: new Date(r.created_at),
          updatedAt: new Date(r.updated_at),
        };
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('updateCatalogItem')),
    );
  }

  public softDeleteCatalogItem(id: string): Promise<Either<ErrorData, boolean>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<{ id: string }>(
          YARD_SERVICES_SQL.SOFT_DELETE_CATALOG_ITEM,
          [id],
        );
        return res.rows.length > 0;
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('softDeleteCatalogItem')),
    );
  }

  public findCatalogItemById(
    id: string,
  ): Promise<Either<ErrorData, YardServiceCatalogRecord | undefined>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<{
          id: string;
          warehouse_id: string;
          code: string;
          name: string;
          provider_type: ServiceProviderType;
          default_provider_name: string;
          price_usd: number;
          is_active: boolean;
          created_at: Date;
          updated_at: Date;
        }>(YARD_SERVICES_SQL.FIND_CATALOG_ITEM_BY_ID, [id]);
        const r = res.rows[0];
        if (!r) return undefined;
        return {
          id: r.id,
          warehouseId: r.warehouse_id,
          code: r.code,
          name: r.name,
          providerType: r.provider_type,
          defaultProviderName: r.default_provider_name,
          priceUsd: r.price_usd,
          isActive: r.is_active,
          createdAt: new Date(r.created_at),
          updatedAt: new Date(r.updated_at),
        };
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('findCatalogItemById')),
    );
  }

  public listCatalogItems(
    warehouseId?: string,
    includeInactive = false,
  ): Promise<Either<ErrorData, YardServiceCatalogRecord[]>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<{
          id: string;
          warehouse_id: string;
          code: string;
          name: string;
          provider_type: ServiceProviderType;
          default_provider_name: string;
          price_usd: number;
          is_active: boolean;
          created_at: Date;
          updated_at: Date;
        }>(YARD_SERVICES_SQL.LIST_CATALOG_ITEMS, [warehouseId ?? null, includeInactive]);
        return res.rows.map((r) => ({
          id: r.id,
          warehouseId: r.warehouse_id,
          code: r.code,
          name: r.name,
          providerType: r.provider_type,
          defaultProviderName: r.default_provider_name,
          priceUsd: r.price_usd,
          isActive: r.is_active,
          createdAt: new Date(r.created_at),
          updatedAt: new Date(r.updated_at),
        }));
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('listCatalogItems')),
    );
  }

  private ctx(operation: string): IDatabaseErrorContext {
    return {
      databaseType: DatabaseType.POSTGRES,
      adapterName: PostgresYardServicesRepository.name,
      portName: 'IYardServicesRepository',
      operation,
      module: 'yard-services',
    };
  }
}
