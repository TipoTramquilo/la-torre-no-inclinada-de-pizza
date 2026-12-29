import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import { AppErrorFactory, createApplicationContext } from '@core/errors';
import type { ErrorData } from '@core/errors';
import { APPLICATION_ERROR_MESSAGES } from '@core/errors/contracts/application/application-error-messages';
import type { ICommandHandler } from '@core/application/cqrs/command-handler.interface';
import { CommandHandler } from '@core/infrastructure/cqrs/decorators/command-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { Authorize } from '@core/application/aspects/auth/authorize.decorator';
import { Audit } from '@core/application/aspects/audit/audit.decorator';
import { APPLICATION_CORE_TOKENS } from '@core/application/dependency-tokens/core.tokens';
import type { IIdGenerator } from '@core/application/ports/i-id-generator.interface';
import type { ImportPositioningFileResultContract } from '@almacen/contracts';
import { ContainerAdminAuthorizer } from '../../../../containers/application/authorizers/container.authorizers';
import { CUSTOMS_CHANNEL_TOKENS } from '../../dependency-tokens/customs-channel.tokens';
import type { ICustomsChannelRepository } from '../../ports/i-customs-channel-repository.interface';
import type { IPositioningFileParser } from '../../ports/i-positioning-file-parser.interface';
import { ImportPositioningFileCommand } from './import-positioning-file.command';

@Injectable()
@Log()
@Authorize(ContainerAdminAuthorizer)
@Audit<ImportPositioningFileCommand>({
  action: 'POSITIONING_FILE_IMPORTED',
  resourceType: 'Positioning',
  resourceIdFrom: (cmd) => cmd.fileName,
  warehouseIdFrom: (cmd) => cmd.warehouseId,
})
@CommandHandler(ImportPositioningFileCommand)
export class ImportPositioningFileHandler implements ICommandHandler<
  ImportPositioningFileCommand,
  ImportPositioningFileResultContract
> {
  public constructor(
    @Inject(CUSTOMS_CHANNEL_TOKENS.REPOSITORY)
    private readonly repository: ICustomsChannelRepository,
    @Inject(CUSTOMS_CHANNEL_TOKENS.FILE_PARSER)
    private readonly fileParser: IPositioningFileParser,
    @Inject(APPLICATION_CORE_TOKENS.UTILS.ID_GENERATOR)
    private readonly idGenerator: IIdGenerator<string>,
  ) {}

  public async execute(
    command: ImportPositioningFileCommand,
  ): Promise<Either<ErrorData, ImportPositioningFileResultContract>> {
    const parsed = this.fileParser.extractSiglas(command.fileName, command.contentBase64);
    if (parsed.isLeft()) return Either.left(parsed.getLeft());

    const { siglas, warnings } = parsed.getRight();
    const saved = await this.repository.createPositioningBatch({
      batchId: this.idGenerator.generateId(),
      warehouseId: command.warehouseId,
      scheduledFor: command.scheduledFor,
      sourceFileName: command.fileName,
      items: siglas.map((s) => ({
        id: this.idGenerator.generateId(),
        siglas: s,
      })),
    });

    if (saved.isLeft()) {
      const err = saved.getLeft();
      if (err.code === 'DUPLICATE_RESOURCE_CONSTRAINT') {
        return Either.left(
          AppErrorFactory.conflict(
            createApplicationContext('importPositioningFile', {
              resourceType: 'PositioningBatch',
              resourceTargetId: command.scheduledFor,
            }),
            APPLICATION_ERROR_MESSAGES.POSITIONING_BATCH_ALREADY_EXISTS_FOR_DATE(
              command.scheduledFor,
            ),
          ),
        );
      }
      return Either.left(err);
    }
    const batch = saved.getRight();

    return Either.right({
      batch: {
        id: batch.id,
        warehouseId: batch.warehouseId,
        scheduledFor: batch.scheduledFor,
        sourceFileName: batch.sourceFileName,
        totalRequested: batch.totalRequested,
        matchedInYard: batch.matchedInYard,
        notInYard: batch.notInYard,
        createdAt: batch.createdAt.toISOString(),
      },
      extractedSiglas: siglas,
      unprocessableWarnings: warnings,
    });
  }
}
