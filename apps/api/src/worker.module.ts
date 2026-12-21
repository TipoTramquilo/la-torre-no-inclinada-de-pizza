import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { WorkerEnvironmentConfigModule } from './config/env.config';
import { DatabaseModule } from './database/infrastructure/database.module';
import { CoreModule } from '@core/infrastructure/nest-js/core.module';
import { IdempotencyModule } from './idempotency/infrastructure/nest-js/idempotency.module';
import { IdempotencyCleanupService } from './idempotency/infrastructure/jobs/idempotency-cleanup.service';
import { ExchangeRateModule } from './exchange-rate/infrastructure/nest-js/exchange-rate.module';
import { ExchangeRateRefreshService } from './exchange-rate/infrastructure/jobs/exchange-rate-refresh.service';
import { ContainersModule } from './containers/infrastructure/nest-js/containers.module';
import { YardStayCutoffService } from './containers/infrastructure/jobs/yard-stay-cutoff.service';
import { WorkerHeartbeatService } from './worker-heartbeat.service';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    WorkerEnvironmentConfigModule,
    DatabaseModule,
    CoreModule,
    IdempotencyModule,
    ExchangeRateModule,
    ContainersModule,
  ],
  providers: [
    WorkerHeartbeatService,
    IdempotencyCleanupService,
    ExchangeRateRefreshService,
    YardStayCutoffService,
  ],
})
export class WorkerModule {}
