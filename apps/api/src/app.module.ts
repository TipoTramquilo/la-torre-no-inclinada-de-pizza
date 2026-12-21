import { Module } from '@nestjs/common';
import { EnvironmentConfigModule } from './config/env.config';
import { DatabaseModule } from './database/infrastructure/database.module';
import { CoreModule } from '@core/infrastructure/nest-js/core.module';
import { IdempotencyModule } from './idempotency/infrastructure/nest-js/idempotency.module';
import { ExchangeRateModule } from './exchange-rate/infrastructure/nest-js/exchange-rate.module';
import { AuthModule } from './auth/infrastructure/nest-js/auth.module';
import { WarehousesModule } from './warehouses/infrastructure/nest-js/warehouses.module';
import { PortsModule } from './ports/infrastructure/nest-js/ports.module';
import { ExpedientesModule } from './expedientes/infrastructure/nest-js/expedientes.module';
import { ContainersModule } from './containers/infrastructure/nest-js/containers.module';
import { HaulagesModule } from './haulages/infrastructure/nest-js/haulages.module';
import { YardServicesModule } from './yard-services/infrastructure/nest-js/yard-services.module';
import { BillingProjectionModule } from './billing-projection/infrastructure/nest-js/billing-projection.module';
import { CustomsChannelModule } from './customs-channel/infrastructure/nest-js/customs-channel.module';
import { DocumentsModule } from './documents/infrastructure/nest-js/documents.module';
import { OverviewModule } from './overview/infrastructure/nest-js/overview.module';

@Module({
  imports: [
    EnvironmentConfigModule,
    DatabaseModule,
    CoreModule,
    IdempotencyModule,
    ExchangeRateModule,
    AuthModule,
    WarehousesModule,
    PortsModule,
    ExpedientesModule,
    ContainersModule,
    HaulagesModule,
    YardServicesModule,
    BillingProjectionModule,
    CustomsChannelModule,
    DocumentsModule,
    OverviewModule,
  ],
})
export class AppModule {}
