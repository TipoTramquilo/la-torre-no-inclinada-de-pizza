import { Injectable } from '@nestjs/common';
import type { OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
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

  public query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: readonly unknown[],
  ): Promise<QueryResult<T>> {
    return this.getPool().query<T>(text, params as unknown[]);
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

    this.pool = new Pool({
      host: this.config.get<string>('DATABASE_HOST') ?? 'localhost',
      port: this.config.get<number>('DATABASE_PORT') ?? 5432,
      user: this.config.get<string>('DATABASE_USER'),
      password: this.config.get<string>('DATABASE_PASSWORD'),
      database: this.config.get<string>('DATABASE_NAME'),
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
      statement_timeout: 10_000,
    });

    this.pool.on('error', (error: Error) => {
      this.logger.warn(`Postgres pool error: ${error.message}`);
    });

    return this.pool;
  }
}
