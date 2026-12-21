import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import {
  AppErrorFactory,
  createApplicationContext,
  DatabaseType,
  ERROR_TOKENS,
} from '@core/errors';
import type { ErrorData, IDatabaseErrorContext, IInfrastructureErrorMapper } from '@core/errors';
import { APPLICATION_ERROR_MESSAGES } from '@core/errors/contracts/application/application-error-messages';
import type { IQueryHandler } from '@core/application/cqrs/query-handler.interface';
import { QueryHandler } from '@core/infrastructure/cqrs/decorators/query-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { Authorize } from '@core/application/aspects/auth/authorize.decorator';
import { PostgresClient } from '../../../../database/infrastructure/postgres/client/postgres.client';
import { AttachmentDownloadAuthorizer } from '../../authorizers/document.authorizers';
import { DOCUMENTS_TOKENS } from '../../dependency-tokens/documents.tokens';
import type { IDocumentStorage } from '../../ports/i-document-storage.interface';
import { DownloadAttachmentQuery } from './download-attachment.query';

export interface DownloadedAttachment {
  fileName: string;
  mimeType: string;
  bytes: Buffer;
}

interface AttachmentStorageRow {
  file_name: string;
  mime_type: string;
  storage_key: string;
}

@Injectable()
@Log()
@Authorize(AttachmentDownloadAuthorizer)
@QueryHandler(DownloadAttachmentQuery)
export class DownloadAttachmentHandler implements IQueryHandler<
  DownloadAttachmentQuery,
  DownloadedAttachment
> {
  public constructor(
    private readonly db: PostgresClient,
    @Inject(DOCUMENTS_TOKENS.STORAGE)
    private readonly storage: IDocumentStorage,
    @Inject(ERROR_TOKENS.MAPPERS.POSTGRES)
    private readonly pgErrorMapper: IInfrastructureErrorMapper<unknown, IDatabaseErrorContext>,
  ) {}

  public async execute(
    query: DownloadAttachmentQuery,
  ): Promise<Either<ErrorData, DownloadedAttachment>> {
    try {
      const res = await this.db.query<AttachmentStorageRow>(
        `SELECT file_name, mime_type, storage_key
         FROM expediente_attachments
         WHERE id = $1
         LIMIT 1`,
        [query.attachmentId],
      );

      const row = res.rows[0];
      if (!row) {
        return Either.left(
          AppErrorFactory.notFound(
            createApplicationContext('downloadAttachment', {
              resourceType: 'Expediente',
              resourceTargetId: query.attachmentId,
            }),
            APPLICATION_ERROR_MESSAGES.EXPEDIENTE_NOT_FOUND,
          ),
        );
      }

      const contentRes = await this.storage.read(row.storage_key);
      if (contentRes.isLeft()) {
        return Either.left(contentRes.getLeft());
      }

      return Either.right({
        fileName: row.file_name,
        mimeType: row.mime_type,
        bytes: contentRes.getRight(),
      });
    } catch (error) {
      return Either.left(
        this.pgErrorMapper.toErrorData(error, {
          databaseType: DatabaseType.POSTGRES,
          adapterName: DownloadAttachmentHandler.name,
          portName: 'IDocumentStorage',
          operation: 'downloadAttachment',
          module: 'documents',
        }),
      );
    }
  }
}
