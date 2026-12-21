import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import { DatabaseType, ERROR_TOKENS } from '@core/errors';
import type { ErrorData, IDatabaseErrorContext, IInfrastructureErrorMapper } from '@core/errors';
import type { IQueryHandler } from '@core/application/cqrs/query-handler.interface';
import { QueryHandler } from '@core/infrastructure/cqrs/decorators/query-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { Authorize } from '@core/application/aspects/auth/authorize.decorator';
import { ExpedienteAttachmentAuthorizer } from '../../authorizers/document.authorizers';
import { PostgresClient } from '../../../../database/infrastructure/postgres/client/postgres.client';
import type { UploadAttachmentResponse } from '../../commands/upload-attachment/upload-attachment.handler';
import { ListAttachmentsQuery } from './list-attachments.query';

interface AttachmentRow {
  id: string;
  expediente_id: string;
  document_kind: string;
  file_name: string;
  mime_type: string;
  size_bytes: string | number;
  created_at: Date;
}

@Injectable()
@Log()
@Authorize(ExpedienteAttachmentAuthorizer)
@QueryHandler(ListAttachmentsQuery)
export class ListAttachmentsHandler
  implements IQueryHandler<ListAttachmentsQuery, UploadAttachmentResponse[]>
{
  public constructor(
    private readonly db: PostgresClient,
    @Inject(ERROR_TOKENS.MAPPERS.POSTGRES)
    private readonly pgErrorMapper: IInfrastructureErrorMapper<unknown, IDatabaseErrorContext>,
  ) {}

  public execute(
    query: ListAttachmentsQuery,
  ): Promise<Either<ErrorData, UploadAttachmentResponse[]>> {
    return Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<AttachmentRow>(
          `SELECT id, expediente_id, document_kind, file_name, mime_type, size_bytes, created_at
           FROM expediente_attachments
           WHERE expediente_id = $1
           ORDER BY created_at DESC`,
          [query.expedienteId],
        );

        return res.rows.map((row) => ({
          id: row.id,
          expedienteId: row.expediente_id,
          documentKind: row.document_kind,
          fileName: row.file_name,
          mimeType: row.mime_type,
          sizeBytes: Number(row.size_bytes),
          createdAt: new Date(row.created_at).toISOString(),
        }));
      },
      (error) =>
        this.pgErrorMapper.toErrorData(error, {
          databaseType: DatabaseType.POSTGRES,
          adapterName: ListAttachmentsHandler.name,
          portName: 'IDocumentStorage',
          operation: 'listAttachments',
          module: 'documents',
        }),
    );
  }
}
