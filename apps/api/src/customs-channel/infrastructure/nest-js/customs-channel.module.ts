import { Module } from '@nestjs/common';
import { CUSTOMS_CHANNEL_TOKENS } from '../../application/dependency-tokens/customs-channel.tokens';
import { AssignCustomsChannelHandler } from '../../application/commands/assign-customs-channel/assign-customs-channel.handler';
import { CreatePositioningBatchHandler } from '../../application/commands/create-positioning-batch/create-positioning-batch.handler';
import { ImportPositioningFileHandler } from '../../application/commands/import-positioning-file/import-positioning-file.handler';
import { ListPositioningBatchesHandler } from '../../application/queries/list-positioning-batches/list-positioning-batches.handler';
import { GetPositioningBatchDetailHandler } from '../../application/queries/get-positioning-batch-detail/get-positioning-batch-detail.handler';
import { PostgresCustomsChannelRepository } from '../postgres/customs-channel.repository.postgres';
import { PositioningFileParser } from '../parsers/positioning-file.parser';
import { CustomsChannelController } from './customs-channel.controller';

@Module({
  controllers: [CustomsChannelController],
  providers: [
    PostgresCustomsChannelRepository,
    PositioningFileParser,
    {
      provide: CUSTOMS_CHANNEL_TOKENS.REPOSITORY,
      useExisting: PostgresCustomsChannelRepository,
    },
    {
      provide: CUSTOMS_CHANNEL_TOKENS.FILE_PARSER,
      useExisting: PositioningFileParser,
    },
    AssignCustomsChannelHandler,
    CreatePositioningBatchHandler,
    ImportPositioningFileHandler,
    ListPositioningBatchesHandler,
    GetPositioningBatchDetailHandler,
  ],
  exports: [CUSTOMS_CHANNEL_TOKENS.REPOSITORY],
})
export class CustomsChannelModule {}
