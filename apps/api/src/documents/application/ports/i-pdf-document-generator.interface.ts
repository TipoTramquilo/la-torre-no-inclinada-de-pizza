import type { Either } from '@core/types';
import type { ErrorData } from '@core/errors';

export const OFFICIAL_PDF_TYPES = [
  'RECEIPT_ACT',
  'SERVICE_SHEET',
  'SEALING_ACT',
  'EXIT_PASS',
  'PRELIQUIDATION',
] as const;

export type OfficialPdfType = (typeof OFFICIAL_PDF_TYPES)[number];

export interface OfficialPdfPayload {
  docType: OfficialPdfType;
  referenceId: string;
  title: string;
  subtitle: string;
  fields: ReadonlyArray<{ label: string; value: string }>;
  signatureBoxes?: ReadonlyArray<string>;
}

export interface GeneratedPdf {
  fileName: string;
  bytes: Uint8Array;
}

export interface IPdfDocumentGenerator {
  generate(payload: OfficialPdfPayload): Promise<Either<ErrorData, GeneratedPdf>>;
}
