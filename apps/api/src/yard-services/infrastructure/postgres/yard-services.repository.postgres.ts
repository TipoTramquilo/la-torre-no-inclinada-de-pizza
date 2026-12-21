import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import { DatabaseType, ERROR_TOKENS } from '@core/errors';
import type { ErrorData, IDatabaseErrorContext, IInfrastructureErrorMapper } from '@core/errors';
import type { ServiceProviderType, ServiceSheetStatus, SignatureRole } from '@almacen/contracts';
import { PostgresClient } from '../../../database/infrastructure/postgres/client/postgres.client';
import type {
  CreateSealingActRecord,
  CreateServiceSheetRecord,
  CreateYardServiceCatalogRecord,
  IYardServicesRepository,
  ListServiceSheetsFilter,
  SealingActRecord,
  ServiceSheetRecord,
  ServiceSheetsPageResult,
  UpdateYardServiceCatalogRecord,
  YardServiceCatalogRecord,
} from '../../application/ports/i-yard-services-repository.interface';
import { YARD_SERVICES_SQL } from './constants/yard-services.postgres-constants';

interface ServiceSheetRow {
  id: string;
  warehouse_id: string;
  container_id: string;
  container_siglas: string;
  catalog_service_id: string | null;
  sheet_number: string;
  service_name: string;
  provider_type: ServiceProviderType;
  provider_name: string;
  quantity: number;
  unit_price_usd: number;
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
  return {
    id: row.id,
    warehouseId: row.warehouse_id,
    containerId: row.container_id,
    containerSiglas: row.container_siglas,
    catalogServiceId: row.catalog_service_id,
    sheetNumber: row.sheet_number,
    serviceName: row.service_name,
    providerType: row.provider_type,
    providerName: row.provider_name,
    quantity: row.quantity,
    unitPriceUsd: row.unit_price_usd,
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
  public constructor(
    private readonly db: PostgresClient,
    @Inject(ERROR_TOKENS.MAPPERS.POSTGRES)
    private readonly pgErrorMapper: IInfrastructureErrorMapper<unknown, IDatabaseErrorContext>,
  ) {}

  public createServiceSheet(
    record: CreateServiceSheetRecord,
  ): Promise<Either<ErrorData, ServiceSheetRecord>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<ServiceSheetRow>(YARD_SERVICES_SQL.INSERT_SHEET, [
          record.id,
          record.warehouseId,
          record.containerId,
          record.catalogServiceId,
          record.serviceName,
          record.providerType,
          record.providerName,
          record.quantity,
          record.unitPriceUsd,
        ]);
        return mapSheetRow(res.rows[0]);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('createServiceSheet')),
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
        const baseParams = [
          filter.warehouseId ?? null,
          filter.status ?? null,
          filter.search ?? null,
        ];

        const querySql =
          filter.sortOrder === 'asc'
            ? YARD_SERVICES_SQL.FIND_ALL_SHEETS_ASC
            : YARD_SERVICES_SQL.FIND_ALL_SHEETS_DESC;
        const [pageRes, summaryRes] = await Promise.all([
          this.db.query<ServiceSheetRow>(querySql, [
            ...baseParams,
            filter.cursor ?? null,
            limit + 1,
          ]),
          includeSummary
            ? this.db.query<{
                total: number;
                pending: number;
                signed: number;
                total_usd: number;
              }>(YARD_SERVICES_SQL.COUNT_SUMMARY, baseParams)
            : Promise.resolve(null),
        ]);

        const hasMore = pageRes.rows.length > limit;
        const pageRows = hasMore ? pageRes.rows.slice(0, limit) : pageRes.rows;
        const items = pageRows.map(mapSheetRow);
        const nextCursor = hasMore ? (items.at(-1)?.id ?? null) : null;
        const s = summaryRes?.rows[0];

        return {
          items,
          nextCursor,
          hasMore,
          limit,
          ...(includeSummary
            ? {
                summary: {
                  total: s?.total ?? 0,
                  pending: s?.pending ?? 0,
                  signed: s?.signed ?? 0,
                  totalUsd: s?.total_usd ?? 0,
                },
              }
            : {}),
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
        const res = await this.db.query<ServiceSheetRow>(YARD_SERVICES_SQL.SIGN_SHEET, [
          sheetId,
          role,
        ]);
        return mapSheetRow(res.rows[0]);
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
