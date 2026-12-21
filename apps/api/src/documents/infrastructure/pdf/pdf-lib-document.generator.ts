import { Injectable } from '@nestjs/common';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { Either } from '@core/types';
import { ErrorData, ErrorLayer } from '@core/errors';
import { INFRASTRUCTURE_ERROR_MESSAGES } from '@core/errors/contracts/infrastructure/infrastructure-error-messages';
import type {
  GeneratedPdf,
  IPdfDocumentGenerator,
  OfficialPdfPayload,
} from '../../application/ports/i-pdf-document-generator.interface';

@Injectable()
export class PdfLibDocumentGenerator implements IPdfDocumentGenerator {
  public generate(payload: OfficialPdfPayload): Promise<Either<ErrorData, GeneratedPdf>> {
    return Either.tryCatchAsync(
      async () => {
        const pdfDoc = await PDFDocument.create();
        const page = pdfDoc.addPage([612, 792]); // Letter
        const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
        const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

        const charcoal = rgb(0.11, 0.098, 0.09); // #1C1917
        const ink = rgb(0.145, 0.133, 0.118); // #25221E
        const muted = rgb(0.443, 0.416, 0.376); // #716A60
        const warmPaper = rgb(0.969, 0.961, 0.945); // #F7F5F1
        const highlightBg = rgb(0.933, 0.918, 0.89); // #EEEAE3
        const border = rgb(0.835, 0.812, 0.773); // #D5CFC5
        const white = rgb(1, 1, 1);
        const lightStone = rgb(0.78, 0.753, 0.71);

        // Encabezado corporativo oscuro
        page.drawRectangle({
          x: 0,
          y: 694,
          width: 612,
          height: 98,
          color: charcoal,
        });

        // Monograma FNP
        page.drawRectangle({
          x: 44,
          y: 726,
          width: 46,
          height: 36,
          borderColor: lightStone,
          borderWidth: 1,
          color: rgb(0.17, 0.155, 0.142),
        });
        page.drawText('FNP', {
          x: 54,
          y: 739,
          size: 13,
          font: fontBold,
          color: white,
        });

        // Título y subtítulo del documento
        page.drawText(payload.title, {
          x: 104,
          y: 746,
          size: 14,
          font: fontBold,
          color: white,
        });
        page.drawText(payload.subtitle, {
          x: 104,
          y: 728,
          size: 9.5,
          font: fontRegular,
          color: lightStone,
        });

        // Folio y fecha a la derecha
        const emittedDate = new Date().toLocaleDateString('es-VE', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        });
        const refText = payload.referenceId;
        const refWidth = fontBold.widthOfTextAtSize(refText, 11);
        page.drawText(refText, {
          x: 568 - refWidth,
          y: 746,
          size: 11,
          font: fontBold,
          color: white,
        });
        const dateText = `Emitido: ${emittedDate}`;
        const dateWidth = fontRegular.widthOfTextAtSize(dateText, 8.5);
        page.drawText(dateText, {
          x: 568 - dateWidth,
          y: 730,
          size: 8.5,
          font: fontRegular,
          color: lightStone,
        });

        // Sección de detalles en tabla elegante
        let y = 660;
        page.drawText('DETALLE DEL DOCUMENTO', {
          x: 44,
          y,
          size: 8.5,
          font: fontBold,
          color: muted,
        });
        y -= 10;

        const tableX = 44;
        const tableWidth = 524;
        const rowHeight = 28;
        const tableHeight = payload.fields.length * rowHeight;

        // Marco exterior de la tabla
        page.drawRectangle({
          x: tableX,
          y: y - tableHeight,
          width: tableWidth,
          height: tableHeight,
          borderColor: border,
          borderWidth: 1,
          color: white,
        });

        for (let idx = 0; idx < payload.fields.length; idx += 1) {
          const field = payload.fields[idx];
          const rowTop = y - idx * rowHeight;
          const rowBottom = rowTop - rowHeight;
          const isTotal =
            field.label.toLowerCase().includes('total') ||
            field.label.toLowerCase().includes('equivalente');

          if (isTotal) {
            page.drawRectangle({
              x: tableX + 0.5,
              y: rowBottom + 0.5,
              width: tableWidth - 1,
              height: rowHeight - 1,
              color: highlightBg,
            });
          } else if (idx % 2 === 1) {
            page.drawRectangle({
              x: tableX + 0.5,
              y: rowBottom + 0.5,
              width: tableWidth - 1,
              height: rowHeight - 1,
              color: warmPaper,
            });
          }

          if (idx > 0) {
            page.drawLine({
              start: { x: tableX, y: rowTop },
              end: { x: tableX + tableWidth, y: rowTop },
              thickness: 0.5,
              color: border,
            });
          }

          page.drawText(field.label, {
            x: tableX + 14,
            y: rowBottom + 10,
            size: 9.5,
            font: isTotal ? fontBold : fontRegular,
            color: isTotal ? ink : muted,
          });

          page.drawText(field.value, {
            x: tableX + 195,
            y: rowBottom + 10,
            size: isTotal ? 10.5 : 9.5,
            font: fontBold,
            color: ink,
          });
        }

        // Recuadros de firmas al pie
        if (payload.signatureBoxes && payload.signatureBoxes.length > 0) {
          const sigSectionY = 192;
          page.drawText('CONFORMIDAD Y FIRMAS', {
            x: 44,
            y: sigSectionY + 14,
            size: 8.5,
            font: fontBold,
            color: muted,
          });

          const count = payload.signatureBoxes.length;
          const totalWidth = 524;
          const gap = 14;
          const boxWidth = (totalWidth - gap * (count - 1)) / count;
          const boxHeight = 86;
          const boxBottom = sigSectionY - boxHeight;

          for (let i = 0; i < count; i += 1) {
            const x = 44 + i * (boxWidth + gap);
            page.drawRectangle({
              x,
              y: boxBottom,
              width: boxWidth,
              height: boxHeight,
              borderColor: border,
              borderWidth: 0.8,
              color: warmPaper,
            });
            page.drawLine({
              start: { x: x + 14, y: boxBottom + 28 },
              end: { x: x + boxWidth - 14, y: boxBottom + 28 },
              thickness: 0.8,
              color: ink,
            });
            const label = payload.signatureBoxes[i];
            const labelW = fontBold.widthOfTextAtSize(label, 8.5);
            page.drawText(label, {
              x: x + (boxWidth - labelW) / 2,
              y: boxBottom + 12,
              size: 8.5,
              font: fontBold,
              color: ink,
            });
          }
        }

        // Pie de página
        page.drawLine({
          start: { x: 44, y: 54 },
          end: { x: 568, y: 54 },
          thickness: 0.5,
          color: border,
        });
        page.drawText('FNP - Almacenadora General de Deposito', {
          x: 44,
          y: 38,
          size: 8,
          font: fontRegular,
          color: muted,
        });
        const footerRight = `Documento ${payload.referenceId}`;
        const footerRightW = fontRegular.widthOfTextAtSize(footerRight, 8);
        page.drawText(footerRight, {
          x: 568 - footerRightW,
          y: 38,
          size: 8,
          font: fontRegular,
          color: muted,
        });

        const bytes = await pdfDoc.save();
        const safeRef = payload.referenceId.replaceAll(/[^A-Za-z0-9_-]/g, '_');
        return {
          fileName: `${payload.docType.toLowerCase()}-${safeRef}.pdf`,
          bytes,
        };
      },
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
}
