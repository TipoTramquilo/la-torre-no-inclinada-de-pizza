import { Injectable } from '@nestjs/common';
import type { OnModuleInit } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { AppLogger } from '@core/infrastructure/logger/app-logger';
import {
  WORKER_HEARTBEAT_INTERVAL_MS,
  WORKER_HEARTBEAT_NAME,
} from '@core/infrastructure/health/worker-heartbeat';
import { PostgresClient } from './database/infrastructure/postgres/client/postgres.client';

const UPSERT_HEARTBEAT_SQL = `
  INSERT INTO worker_heartbeats (worker_name, last_seen_at)
  VALUES ($1, NOW())
  ON CONFLICT (worker_name)
  DO UPDATE SET last_seen_at = EXCLUDED.last_seen_at
`;

/**
 * Escribe el latido periódico del worker en PostgreSQL (`worker_heartbeats`),
 * evitando dependencia de Redis.
 */
@Injectable()
export class WorkerHeartbeatService implements OnModuleInit {
  private readonly logger = new AppLogger('WorkerHeartbeatService');

  public constructor(private readonly postgres: PostgresClient) {}

  public async onModuleInit(): Promise<void> {
    await this.beat();
  }

  @Interval(WORKER_HEARTBEAT_INTERVAL_MS)
  public async beat(): Promise<void> {
    try {
      await this.postgres.query(UPSERT_HEARTBEAT_SQL, [WORKER_HEARTBEAT_NAME]);
    } catch (error) {
      this.logger.warn(
        `Worker heartbeat write failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
