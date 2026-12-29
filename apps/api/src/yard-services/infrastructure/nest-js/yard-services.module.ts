import { Module } from '@nestjs/common';
import { YARD_SERVICES_TOKENS } from '../../application/dependency-tokens/yard-services.tokens';
import { CreateServiceSheetHandler } from '../../application/commands/create-service-sheet/create-service-sheet.handler';
import { RemoveServiceSheetItemHandler } from '../../application/commands/remove-service-sheet-item/remove-service-sheet-item.handler';
import { SignServiceSheetHandler } from '../../application/commands/sign-service-sheet/sign-service-sheet.handler';
import { CreateSealingActHandler } from '../../application/commands/create-sealing-act/create-sealing-act.handler';
import { CreateYardServiceCatalogItemHandler } from '../../application/commands/create-catalog-item/create-catalog-item.handler';
import { UpdateYardServiceCatalogItemHandler } from '../../application/commands/update-catalog-item/update-catalog-item.handler';
import { DeleteYardServiceCatalogItemHandler } from '../../application/commands/delete-catalog-item/delete-catalog-item.handler';
import { ListServiceSheetsHandler } from '../../application/queries/list-service-sheets/list-service-sheets.handler';
import { ListSealingActsHandler } from '../../application/queries/list-sealing-acts/list-sealing-acts.handler';
import { ListYardServiceCatalogHandler } from '../../application/queries/list-catalog/list-catalog.handler';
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
    RemoveServiceSheetItemHandler,
    SignServiceSheetHandler,
    CreateSealingActHandler,
    CreateYardServiceCatalogItemHandler,
    UpdateYardServiceCatalogItemHandler,
    DeleteYardServiceCatalogItemHandler,
    ListServiceSheetsHandler,
    ListSealingActsHandler,
    ListYardServiceCatalogHandler,
  ],
  exports: [YARD_SERVICES_TOKENS.REPOSITORY],
})
export class YardServicesModule {}
