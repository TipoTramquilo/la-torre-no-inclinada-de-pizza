import crypto from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import {
  AppErrorFactory,
  createApplicationContext,
  DatabaseType,
  ERROR_TOKENS,
} from '@core/errors';
import type { ErrorData, IDatabaseErrorContext, IInfrastructureErrorMapper } from '@core/errors';
import type { ICommandHandler } from '@core/application/cqrs/command-handler.interface';
import { CommandHandler } from '@core/infrastructure/cqrs/decorators/command-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { Audit } from '@core/application/aspects/audit/audit.decorator';
import { Authorize } from '@core/application/aspects/auth/authorize.decorator';
import { ExpedienteAttachmentAuthorizer } from '../../authorizers/document.authorizers';
import { APPLICATION_CORE_TOKENS } from '@core/application/dependency-tokens/core.tokens';
import type { IIdGenerator } from '@core/application/ports/i-id-generator.interface';
import { PostgresClient } from '../../../../database/infrastructure/postgres/client/postgres.client';
import { DOCUMENTS_TOKENS } from '../../dependency-tokens/documents.tokens';
import type { IDocumentStorage } from '../../ports/i-document-storage.interface';
import { detectMimeByMagicBytes } from '../../../infrastructure/validation/magic-bytes.validator';
import { UploadAttachmentCommand } from './upload-attachment.command';

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB

const MIME_TO_EXTENSION: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
};

export interface UploadAttachmentResponse {
  id: string;
  expedienteId: string;
  documentKind: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

@Injectable()
@Log()
@Authorize(ExpedienteAttachmentAuthorizer)
@Audit<UploadAttachmentCommand>({
  action: 'ATTACHMENT_UPLOADED',
  resourceType: 'Expediente',
  resourceIdFrom: (cmd) => cmd.expedienteId,
  warehouseIdFrom: (cmd) => cmd.warehouseId,
})
@CommandHandler(UploadAttachmentCommand)
export class UploadAttachmentHandler implements ICommandHandler<
  UploadAttachmentCommand,
  UploadAttachmentResponse
> {
  public constructor(
    @Inject(DOCUMENTS_TOKENS.STORAGE)
    private readonly storage: IDocumentStorage,
    private readonly db: PostgresClient,
    @Inject(APPLICATION_CORE_TOKENS.UTILS.ID_GENERATOR)
    private readonly idGenerator: IIdGenerator<string>,
    @Inject(ERROR_TOKENS.MAPPERS.POSTGRES)
    private readonly pgErrorMapper: IInfrastructureErrorMapper<unknown, IDatabaseErrorContext>,
  ) {}

  public async execute(
    command: UploadAttachmentCommand,
  ): Promise<Either<ErrorData, UploadAttachmentResponse>> {
    const buffer = Buffer.from(command.contentBase64, 'base64');
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_ATTACHMENT_BYTES) {
      return Either.left(
        AppErrorFactory.validation(
          createApplicationContext('uploadAttachment', {
            resourceType: 'Expediente',
            resourceTargetId: command.expedienteId,
          }),
          { contentBase64: 'El archivo adjunto debe pesar entre 1 byte y 10 MB.' },
        ),
      );
    }

    const mimeType = detectMimeByMagicBytes(buffer);
    if (!mimeType) {
      return Either.left(
        AppErrorFactory.validation(
          createApplicationContext('uploadAttachment', {
            resourceType: 'Expediente',
            resourceTargetId: command.expedienteId,
          }),
          { contentBase64: 'Formato de archivo no permitido (solo PDF, PNG, JPEG o XLSX reales).' },
        ),
      );
    }

    const id = this.idGenerator.generateId();
    const ext = MIME_TO_EXTENSION[mimeType] ?? 'bin';
    const contentHash = crypto.createHash('sha256').update(buffer).digest('hex');
    const storageKey = `blobs/${contentHash}.${ext}`;

    const existingBlob = await Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<{ id: string }>(
          `SELECT id
           FROM expediente_attachments
           WHERE storage_key = $1
           LIMIT 1`,
          [storageKey],
        );
        return res.rows.length > 0;
      },
      (error) =>
        this.pgErrorMapper.toErrorData(error, {
          databaseType: DatabaseType.POSTGRES,
          adapterName: UploadAttachmentHandler.name,
          portName: 'IDocumentStorage',
          operation: 'checkExistingBlob',
          module: 'documents',
        }),
    );
    if (existingBlob.isLeft()) return Either.left(existingBlob.getLeft());

    const alreadyStored = existingBlob.getRight();
    if (!alreadyStored) {
      const written = await this.storage.write(storageKey, buffer);
      if (written.isLeft()) return Either.left(written.getLeft());
    }

    const persisted = await Either.tryCatchAsync(
      async () => {
        const res = await this.db.query<{ created_at: Date }>(
          `INSERT INTO expediente_attachments (
             id, warehouse_id, expediente_id, document_kind, file_name, mime_type, size_bytes, storage_key, uploaded_by
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           RETURNING created_at`,
          [
            id,
            command.warehouseId,
            command.expedienteId,
            command.documentKind,
            command.fileName,
            mimeType,
            buffer.byteLength,
            storageKey,
            command.uploadedBy,
          ],
        );
        return res.rows[0];
      },
      (error) =>
        this.pgErrorMapper.toErrorData(error, {
          databaseType: DatabaseType.POSTGRES,
          adapterName: UploadAttachmentHandler.name,
          portName: 'IDocumentStorage',
          operation: 'insertAttachment',
          module: 'documents',
        }),
    );

    if (persisted.isLeft()) {
      if (!alreadyStored) {
        await this.storage.remove(storageKey);
      }
      return Either.left(persisted.getLeft());
    }

    return Either.right({
      id,
      expedienteId: command.expedienteId,
      documentKind: command.documentKind,
      fileName: command.fileName,
      mimeType,
      sizeBytes: buffer.byteLength,
      createdAt: new Date(persisted.getRight().created_at).toISOString(),
    });
  }
}
