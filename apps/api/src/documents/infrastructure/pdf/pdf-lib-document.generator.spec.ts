import { describe, expect, it } from 'vitest';
import { PdfLibDocumentGenerator } from './pdf-lib-document.generator';

describe('PdfLibDocumentGenerator (RNF-04)', () => {
  it('genera un PDF imprimible válido con encabezado %PDF- para Hoja de Servicios ISO 9001', async () => {
    const generator = new PdfLibDocumentGenerator();
    const res = await generator.generate({
      docType: 'SERVICE_SHEET',
      referenceId: 'HS-2026-0001',
      title: 'HOJA DE SERVICIOS DE PATIO (ISO 9001)',
      subtitle: '3 Firmas Obligatorias',
      fields: [
        { label: 'Contenedor', value: 'MSKU1234567' },
        { label: 'Servicio', value: 'Vaciado y Reconocimiento' },
      ],
      signatureBoxes: ['SENIAT', 'Agente Aduanal', 'Encargado de Patio'],
    });

    expect(res.isRight()).toBe(true);
    const pdf = res.getRight();
    expect(pdf.fileName).toBe('service_sheet-HS-2026-0001.pdf');
    expect(Buffer.from(pdf.bytes.slice(0, 5)).toString('ascii')).toBe('%PDF-');
  });
});
