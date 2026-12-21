import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { PositioningFileParser } from './positioning-file.parser';

function buildMinimalXlsx(sharedStringsXml: string): Buffer {
  const entryName = Buffer.from('xl/sharedStrings.xml', 'utf8');
  const compressed = deflateRawSync(Buffer.from(sharedStringsXml, 'utf8'));
  const header = Buffer.alloc(30);
  header.writeUInt32LE(0x04034b50, 0); // local file header
  header.writeUInt16LE(20, 4); // version
  header.writeUInt16LE(0, 6); // flags
  header.writeUInt16LE(8, 8); // deflate
  header.writeUInt32LE(compressed.length, 18); // compressed size
  header.writeUInt32LE(sharedStringsXml.length, 22); // uncompressed size
  header.writeUInt16LE(entryName.length, 26); // filename len
  header.writeUInt16LE(0, 28); // extra len
  return Buffer.concat([header, entryName, compressed]);
}

describe('PositioningFileParser (RF-21 — Excel .xlsx y PDF SENIAT)', () => {
  const parser = new PositioningFileParser();

  it('extrae siglas únicas desde un archivo Excel .xlsx comprimido', () => {
    const xml =
      '<sst><si><t>MSKU1234567</t></si><si><t>CMAU7654321</t></si><si><t>MSKU1234567</t></si></sst>';
    const xlsx = buildMinimalXlsx(xml);

    const res = parser.extractSiglas('seniat-dia-siguiente.xlsx', xlsx.toString('base64'));
    expect(res.isRight()).toBe(true);
    expect(res.getRight().siglas).toEqual(['MSKU1234567', 'CMAU7654321']);
  });

  it('extrae siglas desde un PDF generado con texto (pdf-lib)', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    page.drawText('LISTA SENIAT: HLXU1122334 y TCNU9988776', { x: 40, y: 700, font, size: 12 });
    const bytes = await doc.save();

    const res = parser.extractSiglas(
      'posicionamiento-seniat.pdf',
      Buffer.from(bytes).toString('base64'),
    );
    expect(res.isRight()).toBe(true);
    expect(res.getRight().siglas).toEqual(['HLXU1122334', 'TCNU9988776']);
  });

  it('reporta VALIDATION_FAILED si el archivo no contiene siglas procesables', () => {
    const res = parser.extractSiglas(
      'vacio.csv',
      Buffer.from('sin siglas validas aqui', 'utf8').toString('base64'),
    );
    expect(res.isLeft()).toBe(true);
    expect(res.getLeft().code).toBe('VALIDATION_FAILED');
  });
});
