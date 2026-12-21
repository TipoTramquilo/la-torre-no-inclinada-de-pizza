import { Module } from '@nestjs/common';
import { YARD_SERVICES_TOKENS } from '../../application/dependency-tokens/yard-services.tokens';
import { CreateServiceSheetHandler } from '../../application/commands/create-service-sheet/create-service-sheet.handler';
import { SignServiceSheetHandler } from '../../application/commands/sign-service-sheet/sign-service-sheet.handler';
import { CreateSealingActHandler } from '../../application/commands/create-sealing-act/create-sealing-act.handler';
import { ListServiceSheetsHandler } from '../../application/queries/list-service-sheets/list-service-sheets.handler';
import { PostgresYardServicesRepository } from '../postgres/yard-services.repository.postgres';
import { YardServicesController } from './yard-services.controller';

@Module({
  controllers: [YardServicesController],
  providers: [
    PostgresYardServicesRepository,
    {
      provide: YARD_SERVICES_TOKENS.REPOSITORY,
      useExisting: PostgresYardServicesRepository,
    },
    CreateServiceSheetHandler,
    SignServiceSheetHandler,
    CreateSealingActHandler,
    ListServiceSheetsHandler,
  ],
  exports: [YARD_SERVICES_TOKENS.REPOSITORY],
})
export class YardServicesModule {}
