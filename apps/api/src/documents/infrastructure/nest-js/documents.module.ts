import { Module } from '@nestjs/common';
import { DOCUMENTS_TOKENS } from '../../application/dependency-tokens/documents.tokens';
import {
  AttachmentDownloadAuthorizer,
  ExpedienteAttachmentAuthorizer,
  OfficialPdfAccessAuthorizer,
} from '../../application/authorizers/document.authorizers';
import { DownloadAttachmentHandler } from '../../application/queries/download-attachment/download-attachment.handler';
import { GenerateOfficialPdfHandler } from '../../application/queries/generate-official-pdf/generate-official-pdf.handler';
import { ListAttachmentsHandler } from '../../application/queries/list-attachments/list-attachments.handler';
import { UploadAttachmentHandler } from '../../application/commands/upload-attachment/upload-attachment.handler';
import { CloudinaryDocumentStorageAdapter } from '../storage/cloudinary-document-storage.adapter';
import { LocalDocumentStorageAdapter } from '../storage/local-document-storage.adapter';
import { PdfLibDocumentGenerator } from '../pdf/pdf-lib-document.generator';
import { PostgresOfficialPdfDataReader } from '../postgres/official-pdf-data.reader.postgres';
import { DocumentsController } from './documents.controller';

@Module({
  controllers: [DocumentsController],
  providers: [
    LocalDocumentStorageAdapter,
    CloudinaryDocumentStorageAdapter,
    {
      provide: DOCUMENTS_TOKENS.STORAGE,
      useFactory: (
        cloudinary: CloudinaryDocumentStorageAdapter,
        local: LocalDocumentStorageAdapter,
      ) => (cloudinary.isConfigured() ? cloudinary : local),
      inject: [CloudinaryDocumentStorageAdapter, LocalDocumentStorageAdapter],
    },
    PdfLibDocumentGenerator,
    {
      provide: DOCUMENTS_TOKENS.PDF_GENERATOR,
      useExisting: PdfLibDocumentGenerator,
    },
    PostgresOfficialPdfDataReader,
    AttachmentDownloadAuthorizer,
    ExpedienteAttachmentAuthorizer,
    OfficialPdfAccessAuthorizer,
    DownloadAttachmentHandler,
    GenerateOfficialPdfHandler,
    ListAttachmentsHandler,
    UploadAttachmentHandler,
  ],
  exports: [DOCUMENTS_TOKENS.STORAGE, DOCUMENTS_TOKENS.PDF_GENERATOR],
})
export class DocumentsModule {}
