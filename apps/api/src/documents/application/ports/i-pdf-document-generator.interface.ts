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

export interface OfficialPdfTableColumn {
  label: string;
  align?: 'left' | 'right';
  width: number;
}

export interface OfficialPdfTable {
  columns: ReadonlyArray<OfficialPdfTableColumn>;
  rows: ReadonlyArray<ReadonlyArray<string>>;
  totalLabel: string;
  totalValue: string;
}

export interface OfficialPdfPayload {
  docType: OfficialPdfType;
  referenceId: string;
  title: string;
  subtitle: string;
  fields: ReadonlyArray<{ label: string; value: string }>;
  metaGrid?: ReadonlyArray<{ label: string; value: string }>;
  table?: OfficialPdfTable;
  signatureBoxes?: ReadonlyArray<string>;
}

export interface GeneratedPdf {
  fileName: string;
  bytes: Uint8Array;
}

export interface IPdfDocumentGenerator {
  generate(payload: OfficialPdfPayload): Promise<Either<ErrorData, GeneratedPdf>>;
}
