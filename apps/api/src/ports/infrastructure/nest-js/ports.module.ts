import { Module } from '@nestjs/common';
import { PORTS_TOKENS } from '../../application/dependency-tokens/ports.tokens';
import { CreatePortHandler } from '../../application/commands/create-port/create-port.handler';
import { UpdatePortHandler } from '../../application/commands/update-port/update-port.handler';
import { ListPortsHandler } from '../../application/queries/list-ports/list-ports.handler';
import { PostgresPortRepository } from '../postgres/port.repository.postgres';
import { PortsController } from './ports.controller';

@Module({
  controllers: [PortsController],
  providers: [
    PostgresPortRepository,
    {
      provide: PORTS_TOKENS.REPOSITORY,
      useExisting: PostgresPortRepository,
    },
    CreatePortHandler,
    UpdatePortHandler,
    ListPortsHandler,
  ],
  exports: [PORTS_TOKENS.REPOSITORY],
})
export class PortsModule {}
