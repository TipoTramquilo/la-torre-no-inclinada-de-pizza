import { NestFactory } from '@nestjs/core';
import { UtcLogger } from '@core/infrastructure/logger/utc-logger';
import { WorkerModule } from './worker.module';

/**
 * Proceso del worker: mismo código y misma imagen que la API, sin servidor HTTP.
 * Ejecuta tareas programadas (@Cron / @Interval): latido en PostgreSQL,
 * corte diario de permanencia (21d/35d), tasa BCV y limpieza de idempotencia.
 */
export async function runWorker(): Promise<void> {
  // NestJS declara NestApplicationContextOptions como class pero su API recibe un objeto literal
  // oxlint-disable-next-line typescript/no-unsafe-class-instance-assignment
  const app = await NestFactory.createApplicationContext(WorkerModule, {
    logger: new UtcLogger(),
  });

  app.enableShutdownHooks();
}

void runWorker();
