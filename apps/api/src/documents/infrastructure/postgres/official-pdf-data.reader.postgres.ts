import { Injectable } from '@nestjs/common';
import { PostgresClient } from '../../../database/infrastructure/postgres/client/postgres.client';
import type { OfficialPdfType } from '../../application/ports/i-pdf-document-generator.interface';

export interface PdfFieldItem {
  label: string;
  value: string;
}

const SHEET_STATUS_LABELS: Record<string, string> = {
  OPEN: 'Abierta (0/3 firmas)',
  PARTIALLY_SIGNED: 'Firmas en curso',
  SIGNED: 'Firmada (3/3)',
};

const PRELIQ_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Borrador',
  ISSUED: 'Emitida',
  SETTLED: 'Saldada',
  CANCELLED: 'Anulada',
};

const CONTAINER_STATUS_LABELS: Record<string, string> = {
  ON_VESSEL: 'En Buque',
  AT_PORT: 'En Puerto',
  IN_HAULAGE: 'En Acarreo',
  IN_YARD: 'En Patio',
  IN_INSPECTION: 'En Reconocimiento',
  RELEASED: 'Liberado',
  WITHDRAWN: 'Retirado',
  LEGAL_ABANDONMENT: 'Abandono Legal',
};

function formatDateVe(date: Date | null): string {
  if (!date) return 'Pendiente';
  return new Date(date).toLocaleString('es-VE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

@Injectable()
export class PostgresOfficialPdfDataReader {
  public constructor(private readonly db: PostgresClient) {}

  public async loadFields(
    docType: OfficialPdfType,
    referenceId: string,
  ): Promise<PdfFieldItem[]> {
    try {
      if (docType === 'SERVICE_SHEET') {
        const res = await this.db.query<{
          sheet_number: string;
          siglas: string;
          service_name: string;
          provider_name: string;
          quantity: number;
          unit_price_usd: number;
          status: string;
          signed_by_seniat_at: Date | null;
          signed_by_agent_at: Date | null;
          signed_by_yard_at: Date | null;
        }>(
          `SELECT s.sheet_number, c.siglas, s.service_name, s.provider_name, s.quantity,
                  s.unit_price_usd::float8 AS unit_price_usd, s.status,
                  s.signed_by_seniat_at, s.signed_by_agent_at, s.signed_by_yard_at
           FROM service_sheets s
           INNER JOIN containers c ON c.id = s.container_id
           WHERE s.sheet_number = $1 OR s.id::text = $1
           LIMIT 1`,
          [referenceId],
        );
        const r = res.rows[0];
        if (r) {
          return [
            { label: 'Hoja de Servicios', value: r.sheet_number },
            { label: 'Contenedor', value: r.siglas },
            { label: 'Servicio Prestado', value: r.service_name },
            { label: 'Ejecutado por', value: r.provider_name },
            { label: 'Cantidad', value: String(r.quantity) },
            { label: 'Total USD', value: `$${(r.quantity * r.unit_price_usd).toFixed(2)}` },
            { label: 'Estatus', value: SHEET_STATUS_LABELS[r.status] ?? r.status },
            { label: 'Firma SENIAT', value: formatDateVe(r.signed_by_seniat_at) },
            { label: 'Firma Agente Aduanal', value: formatDateVe(r.signed_by_agent_at) },
            { label: 'Firma Encargado de Patio', value: formatDateVe(r.signed_by_yard_at) },
          ];
        }
      }

      if (docType === 'PRELIQUIDATION') {
        const res = await this.db.query<{
          correlative: string;
          siglas: string;
          storage_usd: number;
          extra_storage_usd: number;
          services_usd: number;
          bolipuertos_usd: number;
          discount_usd: number;
          total_usd: number;
          exchange_rate_bcv: number;
          total_ves: number;
          status: string;
          payment_reference: string | null;
        }>(
          `SELECT p.correlative, c.siglas, p.storage_usd::float8 AS storage_usd,
                  p.extra_storage_usd::float8 AS extra_storage_usd,
                  p.services_usd::float8 AS services_usd,
                  p.bolipuertos_usd::float8 AS bolipuertos_usd,
                  p.discount_usd::float8 AS discount_usd,
                  p.total_usd::float8 AS total_usd,
                  p.exchange_rate_bcv::float8 AS exchange_rate_bcv,
                  p.total_ves::float8 AS total_ves,
                  p.status, p.payment_reference
           FROM preliquidations p
           INNER JOIN containers c ON c.id = p.container_id
           WHERE p.correlative = $1 OR p.id::text = $1
           LIMIT 1`,
          [referenceId],
        );
        const r = res.rows[0];
        if (r) {
          const statusLabel = PRELIQ_STATUS_LABELS[r.status] ?? r.status;
          return [
            { label: 'Preliquidacion', value: r.correlative },
            { label: 'Contenedor', value: r.siglas },
            { label: 'Almacenaje / Adicional', value: `$${r.storage_usd.toFixed(2)} / $${r.extra_storage_usd.toFixed(2)}` },
            { label: 'Servicios / Bolipuertos', value: `$${r.services_usd.toFixed(2)} / $${r.bolipuertos_usd.toFixed(2)}` },
            { label: 'Descuento', value: `-$${r.discount_usd.toFixed(2)}` },
            { label: 'Total USD', value: `$${r.total_usd.toFixed(2)}` },
            { label: 'Tasa Oficial BCV', value: `${r.exchange_rate_bcv.toFixed(4)} Bs/USD` },
            { label: 'Total Equivalente Bs', value: `Bs ${r.total_ves.toFixed(2)}` },
            { label: 'Estatus / Ref. Pago', value: `${statusLabel}${r.payment_reference ? ` (${r.payment_reference})` : ''}` },
          ];
        }
      }

      if (docType === 'RECEIPT_ACT' || docType === 'EXIT_PASS') {
        const res = await this.db.query<{
          siglas: string;
          size: string;
          expected_seal_code: string;
          physical_seal_code: string | null;
          yard_slot: string | null;
          sidunea_reference: string | null;
          planilla84_number: string | null;
          exit_pass_number: string | null;
          status: string;
        }>(
          `SELECT siglas, size, expected_seal_code, physical_seal_code, yard_slot,
                  sidunea_reference, planilla84_number, exit_pass_number, status
           FROM containers
           WHERE siglas = $1 OR id::text = $1
           LIMIT 1`,
          [referenceId],
        );
        const r = res.rows[0];
        if (r) {
          return [
            { label: 'Contenedor / Tamano', value: `${r.siglas} (${r.size})` },
            { label: 'Precinto BL / Fisico', value: `${r.expected_seal_code} / ${r.physical_seal_code ?? 'Pendiente'}` },
            { label: 'Ubicacion en Patio', value: r.yard_slot ?? 'Sin asignar' },
            { label: 'Relocalizacion SIDUNEA', value: r.sidunea_reference ?? 'Pendiente' },
            { label: 'Planilla 84 / Pase Salida', value: `${r.planilla84_number ?? 'N/A'} / ${r.exit_pass_number ?? 'N/A'}` },
            { label: 'Estatus Actual', value: CONTAINER_STATUS_LABELS[r.status] ?? r.status },
          ];
        }
      }
    } catch {
      // Fallback limpio a metadatos básicos si la consulta no coincide
    }

    return [
      { label: 'Referencia', value: referenceId },
      { label: 'Fecha de Emision', value: formatDateVe(new Date()) },
    ];
  }
}
