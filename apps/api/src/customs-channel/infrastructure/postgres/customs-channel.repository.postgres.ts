import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import { DatabaseType, ERROR_TOKENS } from '@core/errors';
import type { ErrorData, IDatabaseErrorContext, IInfrastructureErrorMapper } from '@core/errors';
import type { ContainerStatus, CustomsChannel } from '@almacen/contracts';
import { PostgresClient } from '../../../database/infrastructure/postgres/client/postgres.client';
import type {
  ContainerChannelState,
  CreatePositioningBatchInput,
  ICustomsChannelRepository,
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
  yard_slot: string | null;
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
                found?.yard_slot ?? null,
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
    warehouseId?: string,
  ): Promise<Either<ErrorData, PositioningBatchRecord[]>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<BatchRow>(CUSTOMS_CHANNEL_SQL.LIST_BATCHES, [
          warehouseId ?? null,
        ]);
        return res.rows.map((r) => ({
          id: r.id,
          warehouseId: r.warehouse_id,
          scheduledFor: r.scheduled_for,
          sourceFileName: r.source_file_name,
          totalRequested: r.total_requested,
          matchedInYard: r.matched_in_yard,
          notInYard: r.not_in_yard,
          createdAt: new Date(r.created_at),
        }));
      },
      (error) => this.pgErrorMapper.toErrorData(error, this.ctx('listPositioningBatches')),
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
