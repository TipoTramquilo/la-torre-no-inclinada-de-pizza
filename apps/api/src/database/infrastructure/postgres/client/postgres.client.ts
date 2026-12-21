import { performance } from 'node:perf_hooks';
import { Injectable } from '@nestjs/common';
import type { OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RequestContext } from '@core/infrastructure/context/request-context';
import { AppLogger } from '@core/infrastructure/logger/app-logger';
import { Pool } from 'pg';
import type { PoolClient, QueryResult, QueryResultRow } from 'pg';

/**
 * Cliente crudo único de PostgreSQL sobre un pool de `pg`.
 * Ningún módulo instancia `Pool` por su cuenta; el pool se inicializa en diferido.
 */
@Injectable()
export class PostgresClient implements OnApplicationShutdown {
  private readonly logger = new AppLogger('PostgresClient');
  private pool?: Pool;

  public constructor(private readonly config: ConfigService) {}

  public async query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: readonly unknown[],
  ): Promise<QueryResult<T>> {
    const start = performance.now();
    RequestContext.startDbQuery();
    try {
      return await this.getPool().query<T>(text, params as unknown[]);
    } finally {
      RequestContext.endDbQuery(performance.now() - start);
    }
  }

  public async transaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.getPool().connect();
    let releaseError: Error | undefined;

    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        releaseError =
          rollbackError instanceof Error ? rollbackError : new Error(String(rollbackError));
        this.logger.warn(`Postgres rollback failed: ${releaseError.message}`);
      }
      throw error;
    } finally {
      client.release(releaseError);
    }
  }

  public async onApplicationShutdown(): Promise<void> {
    if (!this.pool) return;
    await this.pool.end().catch(() => undefined);
  }

  private getPool(): Pool {
    if (this.pool) return this.pool;

    const databaseUrl = (this.config.get<string>('DATABASE_URL') ?? '').trim();
    const sslEnabled =
      (this.config.get<boolean>('DATABASE_SSL') ?? false) ||
      databaseUrl.includes('supabase.co') ||
      databaseUrl.includes('supabase.com');

    const parsedMax = Number.parseInt(this.config.get<string>('PG_POOL_MAX') ?? '5', 10);
    const maxConnections = Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : 5;

    this.pool = new Pool({
      connectionString: databaseUrl,
      ssl: sslEnabled ? { rejectUnauthorized: false } : undefined,
      max: maxConnections,
      idleTimeoutMillis: 180_000,
      connectionTimeoutMillis: 5_000,
      statement_timeout: 10_000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10_000,
    });

    this.pool.on('error', (error: Error) => {
      this.logger.warn(`Postgres pool error: ${error.message}`);
    });

    return this.pool;
  }
}
