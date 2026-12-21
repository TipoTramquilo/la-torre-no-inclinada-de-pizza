import { setImmediate as yieldToEventLoop } from 'node:timers/promises';
import { Injectable } from '@nestjs/common';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { Either } from '@core/types';
import { ErrorData, ErrorLayer } from '@core/errors';
import { INFRASTRUCTURE_ERROR_MESSAGES } from '@core/errors/contracts/infrastructure/infrastructure-error-messages';
import type {
  GeneratedPdf,
  IPdfDocumentGenerator,
  OfficialPdfPayload,
  OfficialPdfType,
} from '../../application/ports/i-pdf-document-generator.interface';

const PDF_FILE_PREFIX: Record<OfficialPdfType, string> = {
  RECEIPT_ACT: 'Acta-de-Recepcion',
  SERVICE_SHEET: 'Hoja-de-Servicios',
  SEALING_ACT: 'Acta-de-Precintaje',
  EXIT_PASS: 'Pase-de-Salida',
  PRELIQUIDATION: 'Preliquidacion',
};

const MAX_CONCURRENT_PDF_JOBS = 2;
const CACHE_TTL_MS = 60_000;
const MAX_CACHE_ENTRIES = 20;
const CACHEABLE_PDF_TYPES: ReadonlySet<OfficialPdfType> = new Set([
  'RECEIPT_ACT',
  'SEALING_ACT',
  'EXIT_PASS',
]);

function truncateText(text: string, maxChars: number): string {
  return text.length > maxChars ? `${text.slice(0, maxChars - 1)}…` : text;
}

@Injectable()
export class PdfLibDocumentGenerator implements IPdfDocumentGenerator {
  private readonly lanes: Promise<void>[] = Array.from({ length: MAX_CONCURRENT_PDF_JOBS }, () =>
    Promise.resolve(),
  );
  private nextLane = 0;
  private readonly pdfCache = new Map<string, { value: GeneratedPdf; expiresAt: number }>();

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const idx = this.nextLane;
    this.nextLane = (this.nextLane + 1) % this.lanes.length;
    const prev = this.lanes[idx];
    const run = (async () => {
      await prev;
      return task();
    })();
    this.lanes[idx] = (async () => {
      try {
        await run;
      } catch {
        // Keep lane usable after a failed render.
      }
    })();
    return run;
  }

  private getCached(key: string): GeneratedPdf | undefined {
    const entry = this.pdfCache.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.pdfCache.delete(key);
      return undefined;
    }
    return entry.value;
  }

  private setCached(key: string, value: GeneratedPdf): void {
    if (this.pdfCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = this.pdfCache.keys().next().value;
      if (oldestKey !== undefined) this.pdfCache.delete(oldestKey);
    }
    this.pdfCache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
  }

  public generate(payload: OfficialPdfPayload): Promise<Either<ErrorData, GeneratedPdf>> {
    const cacheKey = CACHEABLE_PDF_TYPES.has(payload.docType)
      ? `${payload.docType}:${payload.referenceId}`
      : null;

    if (cacheKey) {
      const cached = this.getCached(cacheKey);
      if (cached) return Promise.resolve(Either.right(cached));
    }

    return Either.tryCatchAsync(
      () => this.enqueue(() => this.renderPdf(payload, cacheKey)),
      (error) =>
        new ErrorData(
          'STORAGE_WRITE_FAILED',
          INFRASTRUCTURE_ERROR_MESSAGES.STORAGE_WRITE_FAILED,
          ErrorLayer.INFRASTRUCTURE,
          {
            adapterName: PdfLibDocumentGenerator.name,
            portName: 'IPdfDocumentGenerator',
            operation: 'generate',
            module: 'documents',
          },
          error instanceof Error ? error : undefined,
        ),
    );
  }

  private async renderPdf(
    payload: OfficialPdfPayload,
    cacheKey: string | null,
  ): Promise<GeneratedPdf> {
    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([612, 792]); // Letter
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

    const ink = rgb(0.11, 0.098, 0.09); // #1C1917
    const muted = rgb(0.47, 0.443, 0.424); // #78716C
    const border = rgb(0.84, 0.827, 0.82); // #D6D3D1
    const lightBorder = rgb(0.906, 0.898, 0.894); // #E7E5E4

    const marginX = 44;
    const contentWidth = 524;

    // Barra superior fina de acento (Opción C · Minimalista / Ahorro de tinta)
    page.drawRectangle({
      x: 0,
      y: 786,
      width: 612,
      height: 6,
      color: ink,
    });

    // Encabezado limpio sobre fondo blanco
    page.drawText('FNP', {
      x: marginX,
      y: 752,
      size: 9.5,
      font: fontBold,
      color: muted,
    });
    page.drawText(payload.title, {
      x: marginX,
      y: 730,
      size: 16,
      font: fontBold,
      color: ink,
    });

    const emittedDate = new Date().toLocaleDateString('es-VE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
    const refWidth = fontBold.widthOfTextAtSize(payload.referenceId, 11.5);
    page.drawText(payload.referenceId, {
      x: marginX + contentWidth - refWidth,
      y: 744,
      size: 11.5,
      font: fontBold,
      color: ink,
    });
    const dateWidth = fontRegular.widthOfTextAtSize(emittedDate, 9);
    page.drawText(emittedDate, {
      x: marginX + contentWidth - dateWidth,
      y: 730,
      size: 9,
      font: fontRegular,
      color: muted,
    });

    // Separador del encabezado
    page.drawLine({
      start: { x: marginX, y: 714 },
      end: { x: marginX + contentWidth, y: 714 },
      thickness: 0.8,
      color: border,
    });

    let y = 692;

    // Grilla de metadatos (4 columnas) si aplica
    if (payload.metaGrid && payload.metaGrid.length > 0) {
      const cols = payload.metaGrid.length;
      const colW = contentWidth / cols;
      for (let i = 0; i < cols; i += 1) {
        const item = payload.metaGrid[i];
        const x = marginX + i * colW;
        page.drawText(item.label.toUpperCase(), {
          x,
          y,
          size: 7.5,
          font: fontBold,
          color: muted,
        });
        page.drawText(truncateText(item.value, 24), {
          x,
          y: y - 14,
          size: 10,
          font: fontBold,
          color: ink,
        });
      }
      y -= 42;
    }

    // Tabla multi-fila (ej. Hoja de Servicios por Contenedor)
    if (payload.table) {
      const { columns, rows, totalLabel, totalValue } = payload.table;

      // Encabezados de tabla
      let colX = marginX;
      for (const col of columns) {
        const label = col.label.toUpperCase();
        const textW = fontBold.widthOfTextAtSize(label, 8);
        const drawX = col.align === 'right' ? colX + col.width - textW : colX;
        page.drawText(label, {
          x: drawX,
          y,
          size: 8,
          font: fontBold,
          color: muted,
        });
        colX += col.width;
      }

      y -= 8;
      page.drawLine({
        start: { x: marginX, y },
        end: { x: marginX + contentWidth, y },
        thickness: 1.5,
        color: ink,
      });
      y -= 18;

      // Filas de ítems
      const rowHeight = 24;
      for (const row of rows) {
        let cellX = marginX;
        for (let c = 0; c < columns.length; c += 1) {
          const col = columns[c];
          const isLast = c === columns.length - 1;
          const font = isLast ? fontBold : fontRegular;
          const color = c === 1 ? muted : ink;
          const maxChars = Math.max(8, Math.floor(col.width / 5.2));
          const text = truncateText(row[c] ?? '', maxChars);
          const textW = font.widthOfTextAtSize(text, 9.5);
          const drawX = col.align === 'right' ? cellX + col.width - textW : cellX;
          page.drawText(text, {
            x: drawX,
            y,
            size: 9.5,
            font,
            color,
          });
          cellX += col.width;
        }
        page.drawLine({
          start: { x: marginX, y: y - 8 },
          end: { x: marginX + contentWidth, y: y - 8 },
          thickness: 0.5,
          color: lightBorder,
        });
        y -= rowHeight;
      }

      // Bloque de Total
      y -= 4;
      page.drawLine({
        start: { x: marginX, y: y + 12 },
        end: { x: marginX + contentWidth, y: y + 12 },
        thickness: 1.5,
        color: ink,
      });
      const totalValW = fontBold.widthOfTextAtSize(totalValue, 14);
      page.drawText(totalValue, {
        x: marginX + contentWidth - totalValW,
        y: y - 8,
        size: 14,
        font: fontBold,
        color: ink,
      });
      const totalLblW = fontBold.widthOfTextAtSize(totalLabel, 8.5);
      page.drawText(totalLabel, {
        x: marginX + contentWidth - totalValW - totalLblW - 18,
        y: y - 6,
        size: 8.5,
        font: fontBold,
        color: muted,
      });
    } else {
      // Tabla clave-valor minimalista para los demás documentos
      const rowHeight = 26;
      for (const field of payload.fields) {
        const isTotal =
          field.label.toLowerCase().includes('total') ||
          field.label.toLowerCase().includes('equivalente');

        page.drawText(field.label, {
          x: marginX,
          y,
          size: 9.5,
          font: isTotal ? fontBold : fontRegular,
          color: isTotal ? ink : muted,
        });
        page.drawText(field.value, {
          x: marginX + 195,
          y,
          size: isTotal ? 10.5 : 9.5,
          font: fontBold,
          color: ink,
        });
        page.drawLine({
          start: { x: marginX, y: y - 9 },
          end: { x: marginX + contentWidth, y: y - 9 },
          thickness: isTotal ? 1.2 : 0.5,
          color: isTotal ? ink : lightBorder,
        });
        y -= rowHeight;
      }
    }

    // Bloque de firmas minimalista al pie
    if (payload.signatureBoxes && payload.signatureBoxes.length > 0) {
      const count = payload.signatureBoxes.length;
      const gap = 24;
      const boxWidth = (contentWidth - gap * (count - 1)) / count;
      const lineY = 112;

      for (let i = 0; i < count; i += 1) {
        const x = marginX + i * (boxWidth + gap);
        page.drawLine({
          start: { x, y: lineY },
          end: { x: x + boxWidth, y: lineY },
          thickness: 0.9,
          color: ink,
        });
        const label = payload.signatureBoxes[i];
        const labelW = fontBold.widthOfTextAtSize(label, 9);
        page.drawText(label, {
          x: x + (boxWidth - labelW) / 2,
          y: lineY - 14,
          size: 9,
          font: fontBold,
          color: ink,
        });
        const sub = i === 0 ? 'Nombre, C.I. y Sello' : 'Nombre, C.I. y Fecha';
        const subW = fontRegular.widthOfTextAtSize(sub, 7.5);
        page.drawText(sub, {
          x: x + (boxWidth - subW) / 2,
          y: lineY - 26,
          size: 7.5,
          font: fontRegular,
          color: muted,
        });
      }
    }

    // Pie de página limpio (solo folio)
    page.drawLine({
      start: { x: marginX, y: 54 },
      end: { x: marginX + contentWidth, y: 54 },
      thickness: 0.5,
      color: lightBorder,
    });
    const footerRightW = fontRegular.widthOfTextAtSize(payload.referenceId, 8);
    page.drawText(payload.referenceId, {
      x: marginX + contentWidth - footerRightW,
      y: 38,
      size: 8,
      font: fontRegular,
      color: muted,
    });

    await yieldToEventLoop();
    const bytes = await pdfDoc.save();
    const safeRef = payload.referenceId.replaceAll(/[^A-Za-z0-9_-]/g, '_');
    const generated: GeneratedPdf = {
      fileName: `${PDF_FILE_PREFIX[payload.docType]}-${safeRef}.pdf`,
      bytes,
    };
    if (cacheKey) {
      this.setCached(cacheKey, generated);
    }
    return generated;
  }
}
