import { Module } from '@nestjs/common';
import { HAULAGES_TOKENS } from '../../application/dependency-tokens/haulages.tokens';
import { CreateHaulageHandler } from '../../application/commands/create-haulage/create-haulage.handler';
import { AdvanceHaulageMilestoneHandler } from '../../application/commands/advance-haulage-milestone/advance-haulage-milestone.handler';
import { ListHaulagesHandler } from '../../application/queries/list-haulages/list-haulages.handler';
import { GetHaulageSettlementHandler } from '../../application/queries/get-haulage-settlement/get-haulage-settlement.handler';
import { PostgresHaulageRepository } from '../postgres/haulage.repository.postgres';
import { HaulagesController } from './haulages.controller';

@Module({
  controllers: [HaulagesController],
  providers: [
    PostgresHaulageRepository,
    {
      provide: HAULAGES_TOKENS.REPOSITORY,
      useExisting: PostgresHaulageRepository,
    },
    CreateHaulageHandler,
    AdvanceHaulageMilestoneHandler,
    ListHaulagesHandler,
    GetHaulageSettlementHandler,
  ],
  exports: [HAULAGES_TOKENS.REPOSITORY],
})
export class HaulagesModule {}
