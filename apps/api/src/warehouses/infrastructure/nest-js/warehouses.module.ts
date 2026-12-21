import { Module } from '@nestjs/common';
import { WAREHOUSES_TOKENS } from '../../application/dependency-tokens/warehouses.tokens';
import { CreateWarehouseHandler } from '../../application/commands/create-warehouse/create-warehouse.handler';
import { UpdateWarehouseHandler } from '../../application/commands/update-warehouse/update-warehouse.handler';
import { ListWarehousesHandler } from '../../application/queries/list-warehouses/list-warehouses.handler';
import { PostgresWarehouseRepository } from '../postgres/warehouse.repository.postgres';
import { WarehousesController } from './warehouses.controller';

@Module({
  controllers: [WarehousesController],
  providers: [
    PostgresWarehouseRepository,
    {
      provide: WAREHOUSES_TOKENS.REPOSITORY,
      useExisting: PostgresWarehouseRepository,
    },
    CreateWarehouseHandler,
    UpdateWarehouseHandler,
    ListWarehousesHandler,
  ],
  exports: [WAREHOUSES_TOKENS.REPOSITORY],
})
export class WarehousesModule {}
