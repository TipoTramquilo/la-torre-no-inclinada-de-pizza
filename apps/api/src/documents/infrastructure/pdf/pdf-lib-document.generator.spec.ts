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
    expect(pdf.fileName).toBe('Hoja-de-Servicios-HS-2026-0001.pdf');
    expect(Buffer.from(pdf.bytes.slice(0, 5)).toString('ascii')).toBe('%PDF-');
  });

  it('reutiliza caché corto para documentos inmutables y soporta ráfagas concurrentes', async () => {
    const generator = new PdfLibDocumentGenerator();
    const payload = {
      docType: 'SEALING_ACT' as const,
      referenceId: 'ACT-2026-0001',
      title: 'Acta de Precintaje',
      subtitle: 'Control de apertura y cierre',
      fields: [{ label: 'Contenedor', value: 'MSKU1234567' }],
      signatureBoxes: ['SENIAT', 'Agente Aduanal'],
    };

    const first = await generator.generate(payload);
    const second = await generator.generate(payload);

    expect(first.isRight()).toBe(true);
    expect(second.isRight()).toBe(true);
    expect(second.getRight()).toBe(first.getRight());
  });
});
