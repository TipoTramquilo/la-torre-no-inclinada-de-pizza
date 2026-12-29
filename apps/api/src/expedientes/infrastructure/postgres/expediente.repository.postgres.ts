import { Inject, Injectable } from '@nestjs/common';
import { ShortTtlCache } from '@core/infrastructure/cache/short-ttl-cache';
import { Either } from '@core/types';
import { DatabaseType, ERROR_TOKENS } from '@core/errors';
import type { ErrorData, IDatabaseErrorContext, IInfrastructureErrorMapper } from '@core/errors';
import type {
  CargoType,
  ConsolidatedContainerItemContract,
  EntryModality,
  ExpedienteStatus,
} from '@almacen/contracts';
import { PostgresClient } from '../../../database/infrastructure/postgres/client/postgres.client';
import type {
  ConsolidatedRequestGroup,
  CreateExpedienteRecord,
  CreateHouseBlRecord,
  ExpedienteRecord,
  ExpedientesPageRecord,
  HouseBlRecord,
  IExpedienteRepository,
  ListExpedientesFilter,
} from '../../application/ports/i-expediente-repository.interface';
import {
  buildCountExpedientesSummaryQuery,
  buildFindAllExpedientesQuery,
  EXPEDIENTE_SQL,
} from './constants/expediente.postgres-constants';

interface ExpedienteRow {
  id: string;
  warehouse_id: string;
  correlative: string;
  master_bl: string;
  vessel_name: string;
  voyage_number: string;
  shipping_line: string;
  entry_modality: EntryModality | null;
  cargo_type: CargoType;
  customs_agent_id: string | null;
  consignee_name: string;
  seniat_request_number: string | null;
  status: ExpedienteStatus;
  house_bls_count: number;
  created_at: Date;
  updated_at: Date;
}

interface HouseBlRow {
  id: string;
  expediente_id: string;
  house_bl_number: string;
  consignee_name: string;
  description: string | null;
  created_at: Date;
}

function mapExpedienteRow(row: ExpedienteRow): ExpedienteRecord {
  return {
    id: row.id,
    warehouseId: row.warehouse_id,
    correlative: row.correlative,
    masterBl: row.master_bl,
    vesselName: row.vessel_name,
    voyageNumber: row.voyage_number,
    shippingLine: row.shipping_line,
    entryModality: row.entry_modality,
    cargoType: row.cargo_type,
    customsAgentId: row.customs_agent_id,
    consigneeName: row.consignee_name,
    seniatRequestNumber: row.seniat_request_number,
    status: row.status,
    houseBlsCount: row.house_bls_count,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

function mapHouseBlRow(row: HouseBlRow): HouseBlRecord {
  return {
    id: row.id,
    expedienteId: row.expediente_id,
    houseBlNumber: row.house_bl_number,
    consigneeName: row.consignee_name,
    description: row.description,
    createdAt: new Date(row.created_at),
  };
}

@Injectable()
export class PostgresExpedienteRepository implements IExpedienteRepository {
  private readonly summaryCache = new ShortTtlCache<{
    total: number;
    open: number;
    seniatSubmitted: number;
    consolidated: number;
  }>();

  public constructor(
    private readonly db: PostgresClient,
    @Inject(ERROR_TOKENS.MAPPERS.POSTGRES)
    private readonly pgErrorMapper: IInfrastructureErrorMapper<unknown, IDatabaseErrorContext>,
  ) {}

  public create(record: CreateExpedienteRecord): Promise<Either<ErrorData, ExpedienteRecord>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<ExpedienteRow>(EXPEDIENTE_SQL.INSERT, [
          record.id,
          record.warehouseId,
          record.masterBl,
          record.vesselName,
          record.voyageNumber,
          record.shippingLine,
          record.entryModality,
          record.cargoType,
          record.customsAgentId,
          record.consigneeName,
        ]);
        this.summaryCache.clear();
        return mapExpedienteRow(res.rows[0]);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('create')),
    );
  }

  public findById(id: string): Promise<Either<ErrorData, ExpedienteRecord | undefined>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<ExpedienteRow>(EXPEDIENTE_SQL.FIND_BY_ID, [id]);
        return res.rows[0] ? mapExpedienteRow(res.rows[0]) : undefined;
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('findById')),
    );
  }

  public findAll(filter: ListExpedientesFilter): Promise<Either<ErrorData, ExpedientesPageRecord>> {
    return Either.tryCatchAsync(
      async () => {
        const limit = Math.min(Math.max(filter.limit, 1), 100);
        const rowsQuery = buildFindAllExpedientesQuery({ ...filter, limit: limit + 1 });
        const rowsPromise = this.db.query<ExpedienteRow>(rowsQuery.sql, rowsQuery.params);

        // Solo calcula el agregado de KPIs en la primera página (sin cursor);
        // al paginar con cursor ejecuta únicamente el keyset O(log N).
        const summaryCacheKey =
          !filter.cursor && !filter.status && !filter.search
            ? `${filter.warehouseId ?? ''}|${filter.customsAgentId ?? ''}`
            : null;
        const cachedSummary = summaryCacheKey ? this.summaryCache.get(summaryCacheKey) : undefined;

        const summaryQuery =
          filter.cursor || cachedSummary ? null : buildCountExpedientesSummaryQuery(filter);
        const summaryPromise = summaryQuery
          ? this.db.query<{
              total: number;
              open: number;
              seniat_submitted: number;
              consolidated: number;
            }>(summaryQuery.sql, summaryQuery.params)
          : Promise.resolve(null);

        const [rowsRes, summaryRes] = await Promise.all([rowsPromise, summaryPromise]);

        const hasMore = rowsRes.rows.length > limit;
        const pageRows = hasMore ? rowsRes.rows.slice(0, limit) : rowsRes.rows;
        const items = pageRows.map(mapExpedienteRow);
        const nextCursor = hasMore && items.length > 0 ? items[items.length - 1].id : null;
        const s = summaryRes?.rows[0];
        const summary =
          cachedSummary ??
          (summaryRes
            ? {
                total: s?.total ?? 0,
                open: s?.open ?? 0,
                seniatSubmitted: s?.seniat_submitted ?? 0,
                consolidated: s?.consolidated ?? 0,
              }
            : null);

        if (summaryCacheKey && summary && !cachedSummary) {
          this.summaryCache.set(summaryCacheKey, summary);
        }

        return {
          items,
          nextCursor,
          hasMore,
          summary,
        };
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('findAll')),
    );
  }

  public findHouseBlsByExpedienteId(
    expedienteId: string,
  ): Promise<Either<ErrorData, HouseBlRecord[]>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<HouseBlRow>(EXPEDIENTE_SQL.FIND_HOUSE_BLS, [expedienteId]);
        return res.rows.map(mapHouseBlRow);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('findHouseBlsByExpedienteId')),
    );
  }

  public attachHouseBl(record: CreateHouseBlRecord): Promise<Either<ErrorData, HouseBlRecord>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<HouseBlRow>(EXPEDIENTE_SQL.INSERT_HOUSE_BL, [
          record.id,
          record.expedienteId,
          record.houseBlNumber,
          record.consigneeName,
          record.description,
        ]);
        return mapHouseBlRow(res.rows[0]);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('attachHouseBl')),
    );
  }

  public updateSeniatRequest(
    expedienteId: string,
    seniatRequestNumber: string,
  ): Promise<Either<ErrorData, ExpedienteRecord>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<ExpedienteRow>(EXPEDIENTE_SQL.UPDATE_SENIAT_REQUEST, [
          expedienteId,
          seniatRequestNumber,
        ]);
        this.summaryCache.clear();
        return mapExpedienteRow(res.rows[0]);
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('updateSeniatRequest')),
    );
  }

  public updateBatchSeniatRequest(input: {
    warehouseId?: string;
    vesselName: string;
    voyageNumber: string;
    seniatRequestNumber: string;
  }): Promise<Either<ErrorData, number>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query(EXPEDIENTE_SQL.UPDATE_BATCH_SENIAT_REQUEST, [
          input.warehouseId ?? null,
          input.vesselName,
          input.voyageNumber,
          input.seniatRequestNumber,
        ]);
        this.summaryCache.clear();
        return res.rowCount ?? 0;
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('updateBatchSeniatRequest')),
    );
  }

  public updateEntryModality(
    expedienteId: string,
    entryModality: EntryModality,
  ): Promise<Either<ErrorData, ExpedienteRecord | undefined>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<ExpedienteRow>(EXPEDIENTE_SQL.UPDATE_MODALITY, [
          expedienteId,
          entryModality,
        ]);
        const row = res.rows[0];
        return row ? mapExpedienteRow(row) : undefined;
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('updateEntryModality')),
    );
  }

  public findConsolidatedGroups(
    warehouseId?: string,
  ): Promise<Either<ErrorData, ConsolidatedRequestGroup[]>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<{
          vessel_name: string;
          voyage_number: string;
          shipping_line: string;
          expedientes_count: number;
          containers_count: number;
        }>(EXPEDIENTE_SQL.FIND_CONSOLIDATED_GROUPS, [warehouseId ?? null]);
        return res.rows.map((r) => ({
          vesselName: r.vessel_name,
          voyageNumber: r.voyage_number,
          shippingLine: r.shipping_line,
          expedientesCount: r.expedientes_count,
          containersCount: r.containers_count,
        }));
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('findConsolidatedGroups')),
    );
  }

  public findConsolidatedContainers(filter: {
    warehouseId?: string;
    vesselName: string;
    voyageNumber: string;
  }): Promise<Either<ErrorData, ConsolidatedContainerItemContract[]>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<{
          expediente_id: string;
          correlative: string;
          master_bl: string;
          consignee_name: string;
          cargo_type: CargoType;
          seniat_request_number: string | null;
          container_id: string | null;
          siglas: string | null;
          expected_seal_code: string | null;
          container_status: string | null;
        }>(EXPEDIENTE_SQL.FIND_CONSOLIDATED_CONTAINERS, [
          filter.warehouseId ?? null,
          filter.vesselName,
          filter.voyageNumber,
        ]);
        return res.rows.map((r) => ({
          expedienteId: r.expediente_id,
          correlative: r.correlative,
          masterBl: r.master_bl,
          consigneeName: r.consignee_name,
          cargoType: r.cargo_type,
          seniatRequestNumber: r.seniat_request_number,
          containerId: r.container_id,
          siglas: r.siglas,
          expectedSealCode: r.expected_seal_code,
          containerStatus: r.container_status,
        }));
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('findConsolidatedContainers')),
    );
  }

  private ctx(operation: string): IDatabaseErrorContext {
    return {
      databaseType: DatabaseType.POSTGRES,
      adapterName: PostgresExpedienteRepository.name,
      portName: 'IExpedienteRepository',
      operation,
      module: 'expedientes',
    };
  }
}
