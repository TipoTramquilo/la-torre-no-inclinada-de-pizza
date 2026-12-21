import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import { DatabaseType, ERROR_TOKENS } from '@core/errors';
import type { ErrorData, IDatabaseErrorContext, IInfrastructureErrorMapper } from '@core/errors';
import type { ContainerStatus, CustomsChannel, PositioningItemStatus } from '@almacen/contracts';
import { PostgresClient } from '../../../database/infrastructure/postgres/client/postgres.client';
import type {
  ContainerChannelState,
  CreatePositioningBatchInput,
  ICustomsChannelRepository,
  ListPositioningBatchesFilter,
  PositioningBatchDetailRecord,
  PositioningBatchesPageResult,
  PositioningBatchRecord,
} from '../../application/ports/i-customs-channel-repository.interface';
import { CUSTOMS_CHANNEL_SQL } from './constants/customs-channel.postgres-constants';

interface ContainerStateRow {
  id: string;
  siglas: string;
  status: ContainerStatus;
  customs_channel: CustomsChannel | null;
  updated_at: Date;
}

interface MatchedContainerRow {
  id: string;
  siglas: string;
}

interface BatchRow {
  id: string;
  warehouse_id: string;
  scheduled_for: string;
  source_file_name: string | null;
  total_requested: number;
  matched_in_yard: number;
  not_in_yard: number;
  created_at: Date;
}

@Injectable()
export class PostgresCustomsChannelRepository implements ICustomsChannelRepository {
  public constructor(
    private readonly db: PostgresClient,
    @Inject(ERROR_TOKENS.MAPPERS.POSTGRES)
    private readonly pgErrorMapper: IInfrastructureErrorMapper<unknown, IDatabaseErrorContext>,
  ) {}

  public findContainerState(
    containerId: string,
  ): Promise<Either<ErrorData, ContainerChannelState | undefined>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<ContainerStateRow>(
          CUSTOMS_CHANNEL_SQL.FIND_CONTAINER_STATE,
          [containerId],
        );
        const row = res.rows[0];
        if (!row) return undefined;
        return {
          id: row.id,
          siglas: row.siglas,
          status: row.status,
          customsChannel: row.customs_channel,
          updatedAt: new Date(row.updated_at),
        };
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('findContainerState')),
    );
  }

  public assignChannel(
    containerId: string,
    channel: CustomsChannel,
    nextStatus: ContainerStatus,
  ): Promise<Either<ErrorData, ContainerChannelState>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<ContainerStateRow>(CUSTOMS_CHANNEL_SQL.ASSIGN_CHANNEL, [
          containerId,
          channel,
          nextStatus,
        ]);
        const row = res.rows[0];
        return {
          id: row.id,
          siglas: row.siglas,
          status: row.status,
          customsChannel: row.customs_channel,
          updatedAt: new Date(row.updated_at),
        };
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('assignChannel')),
    );
  }

  public createPositioningBatch(
    input: CreatePositioningBatchInput,
  ): Promise<Either<ErrorData, PositioningBatchRecord>> {
    return Either.tryCatchAsync(
      () =>
        this.db.transaction(async (client) => {
          const batchRes = await client.query<{
            id: string;
            warehouse_id: string;
            scheduled_for: string;
            source_file_name: string | null;
            created_at: Date;
          }>(CUSTOMS_CHANNEL_SQL.INSERT_BATCH, [
            input.batchId,
            input.warehouseId,
            input.scheduledFor,
            input.sourceFileName,
          ]);

          const siglasArray = input.items.map((i) => i.siglas);
          const matchedRes = await client.query<MatchedContainerRow>(
            CUSTOMS_CHANNEL_SQL.FIND_IN_YARD_BY_SIGLAS,
            [input.warehouseId, siglasArray],
          );

          const matchedBySiglas = new Map(matchedRes.rows.map((r) => [r.siglas, r]));
          let matchedInYard = 0;

          await Promise.all(
            input.items.map((item) => {
              const found = matchedBySiglas.get(item.siglas);
              if (found) matchedInYard += 1;
              return client.query(CUSTOMS_CHANNEL_SQL.INSERT_ITEM, [
                item.id,
                input.batchId,
                item.siglas,
                found?.id ?? null,
                found ? 'MATCHED_IN_YARD' : 'NOT_IN_YARD',
              ]);
            }),
          );

          const batch = batchRes.rows[0];
          const totalRequested = input.items.length;
          return {
            id: batch.id,
            warehouseId: batch.warehouse_id,
            scheduledFor: batch.scheduled_for,
            sourceFileName: batch.source_file_name,
            totalRequested,
            matchedInYard,
            notInYard: totalRequested - matchedInYard,
            createdAt: new Date(batch.created_at),
          };
        }),
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('createPositioningBatch')),
    );
  }

  public listPositioningBatches(
    filter: ListPositioningBatchesFilter,
  ): Promise<Either<ErrorData, PositioningBatchesPageResult>> {
    return Either.tryCatchAsync(
      async () => {
        const limit = Math.min(Math.max(filter.limit ?? 20, 1), 100);
        const includeSummary = !filter.cursor;
        const wh = filter.warehouseId ?? null;
        const scheduledFor = filter.scheduledFor ?? null;

        const [pageRes, summaryRes] = await Promise.all([
          this.db.query<BatchRow>(CUSTOMS_CHANNEL_SQL.LIST_BATCHES, [
            wh,
            scheduledFor,
            filter.cursor ?? null,
            limit + 1,
          ]),
          includeSummary
            ? this.db.query<{
                total_batches: number;
                total_matched: number;
                total_not_in_yard: number;
              }>(CUSTOMS_CHANNEL_SQL.COUNT_SUMMARY, [wh, scheduledFor])
            : Promise.resolve(null),
        ]);

        const hasMore = pageRes.rows.length > limit;
        const pageRows = hasMore ? pageRes.rows.slice(0, limit) : pageRes.rows;
        const items = pageRows.map((r) => ({
          id: r.id,
          warehouseId: r.warehouse_id,
          scheduledFor: r.scheduled_for,
          sourceFileName: r.source_file_name,
          totalRequested: r.total_requested,
          matchedInYard: r.matched_in_yard,
          notInYard: r.not_in_yard,
          createdAt: new Date(r.created_at),
        }));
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
                  totalBatches: s?.total_batches ?? 0,
                  totalMatched: s?.total_matched ?? 0,
                  totalNotInYard: s?.total_not_in_yard ?? 0,
                },
              }
            : {}),
        };
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('listPositioningBatches')),
    );
  }

  public findPositioningBatchDetail(
    batchId: string,
  ): Promise<Either<ErrorData, PositioningBatchDetailRecord | undefined>> {
    return Either.tryCatchAsync(
      async () => {
        const [batchRes, itemsRes] = await Promise.all([
          this.db.query<BatchRow>(CUSTOMS_CHANNEL_SQL.FIND_BATCH_BY_ID, [batchId]),
          this.db.query<{
            id: string;
            siglas: string;
            container_id: string | null;
            match_status: PositioningItemStatus;
          }>(CUSTOMS_CHANNEL_SQL.FIND_BATCH_ITEMS, [batchId]),
        ]);

        const b = batchRes.rows[0];
        if (!b) return undefined;

        return {
          id: b.id,
          warehouseId: b.warehouse_id,
          scheduledFor: b.scheduled_for,
          sourceFileName: b.source_file_name,
          totalRequested: b.total_requested,
          matchedInYard: b.matched_in_yard,
          notInYard: b.not_in_yard,
          createdAt: new Date(b.created_at),
          items: itemsRes.rows.map((i) => ({
            id: i.id,
            siglas: i.siglas,
            containerId: i.container_id,
            matchStatus: i.match_status,
          })),
        };
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('findPositioningBatchDetail')),
    );
  }

  private ctx(operation: string): IDatabaseErrorContext {
    return {
      databaseType: DatabaseType.POSTGRES,
      adapterName: PostgresCustomsChannelRepository.name,
      portName: 'ICustomsChannelRepository',
      operation,
      module: 'customs-channel',
    };
  }
}
