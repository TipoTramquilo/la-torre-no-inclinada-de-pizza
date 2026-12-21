import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  HealthLiveResponse,
  HealthReadyResponse,
  HealthServiceStatus,
  HealthStatusResponse,
} from '@almacen/contracts';
import { PostgresClient } from '../../../database/infrastructure/postgres/client/postgres.client';
import { DOLARAPI_DEFAULT_URL } from '../../../config/env.schema';
import { WORKER_HEARTBEAT_NAME, WORKER_HEARTBEAT_TTL_SECONDS } from './worker-heartbeat';

const DEFAULT_DOLARAPI_TIMEOUT_MS = 5000;

@Injectable()
export class HealthCheckService {
  private readonly exchangeRateUrl: string;
  private readonly exchangeRateTimeoutMs: number;

  public constructor(
    private readonly postgres: PostgresClient,
    private readonly config: ConfigService,
  ) {
    this.exchangeRateUrl = this.config.get<string>('DOLARAPI_BASE_URL') ?? DOLARAPI_DEFAULT_URL;
    this.exchangeRateTimeoutMs =
      this.config.get<number>('DOLARAPI_TIMEOUT_MS') ?? DEFAULT_DOLARAPI_TIMEOUT_MS;
  }

  /** Liveness: el proceso HTTP está escuchando. */
  public checkSimple(): HealthLiveResponse {
    return { status: 'ok' };
  }

  /** Readiness: dependencias críticas internas (solo PostgreSQL, sin Redis). */
  public async checkReady(): Promise<HealthReadyResponse> {
    return {
      postgres: await this.checkPostgres(),
    };
  }

  /** Diagnóstico completo: PostgreSQL + Worker (heartbeat en Postgres) + DolarApi BCV. */
  public async checkStatus(): Promise<HealthStatusResponse> {
    const [ready, worker, exchange_rate] = await Promise.all([
      this.checkReady(),
      this.checkWorker(),
      this.checkExchangeRate(),
    ]);

    return {
      ...ready,
      worker,
      exchange_rate,
    };
  }

  private async checkPostgres(): Promise<HealthServiceStatus> {
    const start = Date.now();
    try {
      await this.postgres.query('SELECT 1');
      return {
        status: 'ok',
        latency_ms: Date.now() - start,
      };
    } catch {
      return { status: 'unavailable' };
    }
  }

  private async checkWorker(): Promise<HealthServiceStatus> {
    const start = Date.now();
    try {
      const result = await this.postgres.query<{ alive: boolean }>(
        `SELECT (NOW() - last_seen_at) <= ($2 * INTERVAL '1 second') AS alive
         FROM worker_heartbeats
         WHERE worker_name = $1`,
        [WORKER_HEARTBEAT_NAME, WORKER_HEARTBEAT_TTL_SECONDS],
      );
      const alive = result.rows[0]?.alive ?? false;
      return {
        status: alive ? 'ok' : 'unavailable',
        latency_ms: Date.now() - start,
      };
    } catch {
      return { status: 'unavailable' };
    }
  }

  private async checkExchangeRate(): Promise<HealthServiceStatus> {
    const start = Date.now();
    try {
      const response = await fetch(this.exchangeRateUrl, {
        method: 'GET',
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(this.exchangeRateTimeoutMs),
      });
      return {
        status: response.ok ? 'ok' : 'unavailable',
        latency_ms: Date.now() - start,
      };
    } catch {
      return { status: 'unavailable' };
    }
  }
}
