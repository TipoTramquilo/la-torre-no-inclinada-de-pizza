import { Controller, Get, HttpCode, Inject, Post, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import { APPLICATION_CORE_TOKENS } from '@core/application/dependency-tokens/core.tokens';
import type { CommandBusPort } from '@core/application/cqrs/command-bus.port';
import type { QueryBusPort } from '@core/application/cqrs/query-bus.port';
import { ZodBody, ZodParam } from '@core/infrastructure/pipes/zod-validation.pipe';
import { RequestContext } from '@core/infrastructure/context/request-context';
import { Either } from '@core/types';
import { AppErrorFactory, createApplicationContext } from '@core/errors';
import type { ErrorData } from '@core/errors';
import { APPLICATION_ERROR_MESSAGES } from '@core/errors/contracts/application/application-error-messages';
import { AuthGuard } from '../../../auth/infrastructure/nest-js/auth.guard';
import type { GeneratedPdf } from '../../application/ports/i-pdf-document-generator.interface';
import { DownloadAttachmentQuery } from '../../application/queries/download-attachment/download-attachment.query';
import type { DownloadedAttachment } from '../../application/queries/download-attachment/download-attachment.handler';
import { GenerateOfficialPdfQuery } from '../../application/queries/generate-official-pdf/generate-official-pdf.query';
import { ListAttachmentsQuery } from '../../application/queries/list-attachments/list-attachments.query';
import { UploadAttachmentCommand } from '../../application/commands/upload-attachment/upload-attachment.command';
import type { UploadAttachmentResponse } from '../../application/commands/upload-attachment/upload-attachment.handler';
import {
  OfficialPdfParamsSchema,
  type OfficialPdfParamsDTO,
} from '../dtos/official-pdf.params.dto';

const MAX_BASE64_LENGTH = 24_000_000;
const GLOBAL_WAREHOUSE_ROLES = new Set(['ADMINISTRATION', 'MANAGEMENT', 'EXECUTIVE']);

const UploadAttachmentRequestSchema = z.strictObject({
  warehouseId: z.uuid().optional(),
  documentKind: z.enum(['LETTER', 'MASTER_BL', 'HOUSE_BL', 'SENIAT_LIST', 'OTHER']),
  fileName: z.string().trim().min(3).max(255),
  contentBase64: z.string().min(4).max(MAX_BASE64_LENGTH),
});

const ExpedienteAttachmentParamsSchema = z.strictObject({
  expedienteId: z.uuid(),
});

const AttachmentDownloadParamsSchema = z.strictObject({
  attachmentId: z.uuid(),
});

@Controller('documents')
@UseGuards(AuthGuard)
export class DocumentsController {
  public constructor(
    @Inject(APPLICATION_CORE_TOKENS.BUS.COMMAND)
    private readonly commandBus: CommandBusPort,
    @Inject(APPLICATION_CORE_TOKENS.BUS.QUERY)
    private readonly queryBus: QueryBusPort,
  ) {}

  @Get('attachments/:attachmentId')
  public async downloadAttachment(
    @ZodParam(AttachmentDownloadParamsSchema) params: { attachmentId: string },
    @Res() res: Response,
  ): Promise<Response> {
    const result = await this.queryBus.execute<DownloadAttachmentQuery, DownloadedAttachment>(
      new DownloadAttachmentQuery(params.attachmentId),
    );

    if (result.isLeft()) {
      throw result.getLeft();
    }

    const attachment = result.getRight();
    const asciiFileName = attachment.fileName
      .normalize('NFD')
      .replaceAll(/[\u0300-\u036f]/g, '')
      .replaceAll(/[^\x20-\x7E]/g, '_')
      .replaceAll(/["\r\n\\]/g, '_');
    const encodedFileName = encodeURIComponent(attachment.fileName);
    res.setHeader('Content-Type', attachment.mimeType);
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${asciiFileName}"; filename*=UTF-8''${encodedFileName}`,
    );
    return res.status(200).send(attachment.bytes);
  }

  @Get('expedientes/:expedienteId/attachments')
  public listAttachments(
    @ZodParam(ExpedienteAttachmentParamsSchema) params: { expedienteId: string },
  ): Promise<Either<ErrorData, UploadAttachmentResponse[]>> {
    return this.queryBus.execute<ListAttachmentsQuery, UploadAttachmentResponse[]>(
      new ListAttachmentsQuery(params.expedienteId),
    );
  }

  @Post('expedientes/:expedienteId/attachments')
  @HttpCode(201)
  public uploadAttachment(
    @ZodParam(ExpedienteAttachmentParamsSchema) params: { expedienteId: string },
    @ZodBody(UploadAttachmentRequestSchema)
    body: {
      warehouseId?: string;
      documentKind: 'LETTER' | 'MASTER_BL' | 'HOUSE_BL' | 'SENIAT_LIST' | 'OTHER';
      fileName: string;
      contentBase64: string;
    },
  ): Promise<Either<ErrorData, UploadAttachmentResponse>> {
    const actor = RequestContext.get()?.actor;
    const isGlobalWarehouseRole = actor?.role ? GLOBAL_WAREHOUSE_ROLES.has(actor.role) : false;
    const warehouseId = isGlobalWarehouseRole
      ? (body.warehouseId ?? actor?.warehouseId)
      : (actor?.warehouseId ?? body.warehouseId);
    if (!warehouseId) {
      return Promise.resolve(
        Either.left(
          AppErrorFactory.validation(
            createApplicationContext('uploadAttachment', {
              resourceType: 'Expediente',
              actorId: actor?.id,
            }),
            { warehouseId: APPLICATION_ERROR_MESSAGES.EXPEDIENTE_WAREHOUSE_REQUIRED },
          ),
        ),
      );
    }

    return this.commandBus.execute<UploadAttachmentCommand, UploadAttachmentResponse>(
      new UploadAttachmentCommand({
        warehouseId,
        expedienteId: params.expedienteId,
        documentKind: body.documentKind,
        fileName: body.fileName,
        contentBase64: body.contentBase64,
        uploadedBy: actor?.id ?? null,
      }),
    );
  }

  @Get(':docType/:referenceId/pdf')
  public async downloadOfficialPdf(
    @ZodParam(OfficialPdfParamsSchema) params: OfficialPdfParamsDTO,
    @Res() res: Response,
  ): Promise<Response> {
    const result = await this.queryBus.execute<GenerateOfficialPdfQuery, GeneratedPdf>(
      new GenerateOfficialPdfQuery({
        docType: params.docType,
        referenceId: params.referenceId,
      }),
    );

    if (result.isLeft()) {
      throw result.getLeft();
    }

    const pdf = result.getRight();
    const safeFileName = pdf.fileName.replaceAll(/["\r\n\\]/g, '_');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${safeFileName}"`);
    return res.status(200).send(Buffer.from(pdf.bytes));
  }
}
