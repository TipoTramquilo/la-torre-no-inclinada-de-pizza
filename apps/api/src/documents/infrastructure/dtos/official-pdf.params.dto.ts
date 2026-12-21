import { z } from 'zod';
import { OFFICIAL_PDF_TYPES } from '../../application/ports/i-pdf-document-generator.interface';

export const OfficialPdfParamsSchema = z.strictObject({
  docType: z.enum(OFFICIAL_PDF_TYPES),
  referenceId: z.string().trim().min(1).max(64),
});

export type OfficialPdfParamsDTO = z.infer<typeof OfficialPdfParamsSchema>;
