import { Module } from '@nestjs/common';
import { BILLING_PROJECTION_TOKENS } from '../../application/dependency-tokens/billing-projection.tokens';
import { GeneratePreliquidationHandler } from '../../application/commands/generate-preliquidation/generate-preliquidation.handler';
import { SettlePreliquidationHandler } from '../../application/commands/settle-preliquidation/settle-preliquidation.handler';
import { CancelPreliquidationHandler } from '../../application/commands/cancel-preliquidation/cancel-preliquidation.handler';
import { CreateTariffRateHandler } from '../../application/commands/create-tariff-rate/create-tariff-rate.handler';
import { UpdateTariffRateHandler } from '../../application/commands/update-tariff-rate/update-tariff-rate.handler';
import { DeleteTariffRateHandler } from '../../application/commands/delete-tariff-rate/delete-tariff-rate.handler';
import { ListPreliquidationsHandler } from '../../application/queries/list-preliquidations/list-preliquidations.handler';
import { ListTariffRatesHandler } from '../../application/queries/list-tariff-rates/list-tariff-rates.handler';
import { GetProjectedBalanceHandler } from '../../application/queries/get-projected-balance/get-projected-balance.handler';
import { PostgresPreliquidationRepository } from '../postgres/preliquidation.repository.postgres';
import { BillingProjectionController } from './billing-projection.controller';

@Module({
  controllers: [BillingProjectionController],
  providers: [
    PostgresPreliquidationRepository,
    {
      provide: BILLING_PROJECTION_TOKENS.REPOSITORY,
      useExisting: PostgresPreliquidationRepository,
    },
    GeneratePreliquidationHandler,
    SettlePreliquidationHandler,
    CancelPreliquidationHandler,
    CreateTariffRateHandler,
    UpdateTariffRateHandler,
    DeleteTariffRateHandler,
    ListPreliquidationsHandler,
    ListTariffRatesHandler,
    GetProjectedBalanceHandler,
  ],
  exports: [BILLING_PROJECTION_TOKENS.REPOSITORY],
})
export class BillingProjectionModule {}
