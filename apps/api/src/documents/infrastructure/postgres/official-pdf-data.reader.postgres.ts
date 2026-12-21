import { Injectable } from '@nestjs/common';
import { PostgresClient } from '../../../database/infrastructure/postgres/client/postgres.client';
import type {
  OfficialPdfTable,
  OfficialPdfType,
} from '../../application/ports/i-pdf-document-generator.interface';

export interface PdfFieldItem {
  label: string;
  value: string;
}

export interface OfficialPdfDocumentData {
  fields: PdfFieldItem[];
  metaGrid?: PdfFieldItem[];
  table?: OfficialPdfTable;
}

const CHANNEL_LABELS: Record<string, string> = {
  GREEN: 'Verde',
  YELLOW: 'Amarillo',
  RED: 'Rojo',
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
  CANCELLED: 'Anulado',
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

function formatUsd(amount: number): string {
  return `$${amount.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

@Injectable()
export class PostgresOfficialPdfDataReader {
  public constructor(private readonly db: PostgresClient) {}

  public async loadDocumentData(
    docType: OfficialPdfType,
    referenceId: string,
  ): Promise<OfficialPdfDocumentData> {
    try {
      if (docType === 'SERVICE_SHEET') {
        const headerRes = await this.db.query<{
          container_id: string;
          siglas: string;
          customs_channel: string | null;
          expediente_correlative: string;
          agent_name: string | null;
        }>(
          `SELECT c.id AS container_id, c.siglas, c.customs_channel,
                  e.correlative AS expediente_correlative,
                  u.full_name AS agent_name
           FROM service_sheets s
           INNER JOIN containers c ON c.id = s.container_id
           INNER JOIN expedientes e ON e.id = c.expediente_id
           LEFT JOIN users u ON u.id = e.customs_agent_id
           WHERE s.sheet_number = $1 OR s.id::text = $1 OR c.siglas = $1
           LIMIT 1`,
          [referenceId],
        );
        const header = headerRes.rows[0];
        if (header) {
          const sheetsRes = await this.db.query<{
            service_name: string;
            provider_type: string;
            provider_name: string;
            quantity: number;
            unit_price_usd: number;
          }>(
            `SELECT service_name, provider_type, provider_name, quantity,
                    unit_price_usd::float8 AS unit_price_usd
             FROM service_sheets
             WHERE container_id = $1
             ORDER BY created_at ASC`,
            [header.container_id],
          );

          let grandTotal = 0;
          const rows = sheetsRes.rows.map((s) => {
            const subtotal = s.quantity * s.unit_price_usd;
            grandTotal += subtotal;
            const typeLabel = s.provider_type === 'OWN' ? 'Propio' : 'Tercero';
            return [
              s.service_name,
              `${s.provider_name} (${typeLabel})`,
              String(s.quantity),
              formatUsd(s.unit_price_usd),
              formatUsd(subtotal),
            ];
          });

          return {
            fields: [],
            metaGrid: [
              { label: 'Contenedor', value: header.siglas },
              { label: 'Expediente', value: header.expediente_correlative },
              { label: 'Agente Aduanal', value: header.agent_name ?? 'No asignado' },
              {
                label: 'Semaforo',
                value: header.customs_channel
                  ? (CHANNEL_LABELS[header.customs_channel] ?? header.customs_channel)
                  : 'Sin canal',
              },
            ],
            table: {
              columns: [
                { label: 'Servicio', align: 'left', width: 175 },
                { label: 'Proveedor', align: 'left', width: 165 },
                { label: 'Cant.', align: 'right', width: 42 },
                { label: 'Precio Unit.', align: 'right', width: 70 },
                { label: 'Total USD', align: 'right', width: 72 },
              ],
              rows,
              totalLabel: `TOTAL SERVICIOS (${rows.length} ${rows.length === 1 ? 'item' : 'items'})`,
              totalValue: `${formatUsd(grandTotal)} USD`,
            },
          };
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
          return {
            fields: [
              { label: 'Preliquidacion', value: r.correlative },
              { label: 'Contenedor', value: r.siglas },
              {
                label: 'Almacenaje / Adicional',
                value: `${formatUsd(r.storage_usd)} / ${formatUsd(r.extra_storage_usd)}`,
              },
              {
                label: 'Servicios / Bolipuertos',
                value: `${formatUsd(r.services_usd)} / ${formatUsd(r.bolipuertos_usd)}`,
              },
              { label: 'Descuento', value: `-${formatUsd(r.discount_usd)}` },
              { label: 'Total USD', value: formatUsd(r.total_usd) },
              { label: 'Tasa Oficial BCV', value: `${r.exchange_rate_bcv.toFixed(4)} Bs/USD` },
              {
                label: 'Total Equivalente Bs',
                value: `Bs. ${r.total_ves.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
              },
              {
                label: 'Estatus / Ref. Pago',
                value: `${statusLabel}${r.payment_reference ? ` (${r.payment_reference})` : ''}`,
              },
            ],
          };
        }
      }

      if (docType === 'SEALING_ACT') {
        const res = await this.db.query<{
          siglas: string;
          expediente_correlative: string;
          previous_seal_code: string;
          new_seal_code: string;
          reason: string;
          issued_at: Date;
        }>(
          `SELECT c.siglas, e.correlative AS expediente_correlative,
                  sa.previous_seal_code, sa.new_seal_code, sa.reason, sa.issued_at
           FROM sealing_acts sa
           INNER JOIN containers c ON c.id = sa.container_id
           INNER JOIN expedientes e ON e.id = c.expediente_id
           WHERE sa.id::text = $1 OR c.siglas = $1
           ORDER BY sa.issued_at DESC
           LIMIT 1`,
          [referenceId],
        );
        const r = res.rows[0];
        if (r) {
          return {
            fields: [
              { label: 'Contenedor', value: r.siglas },
              { label: 'Expediente', value: r.expediente_correlative },
              { label: 'Precinto Anterior', value: r.previous_seal_code },
              { label: 'Nuevo Precinto (Agente Aduanal)', value: r.new_seal_code },
              { label: 'Motivo de Apertura/Cierre', value: r.reason },
              { label: 'Fecha de Emision', value: formatDateVe(r.issued_at) },
            ],
          };
        }
      }

      if (docType === 'RECEIPT_ACT' || docType === 'EXIT_PASS') {
        const res = await this.db.query<{
          siglas: string;
          expediente_correlative: string;
          vessel_name: string;
          entry_modality: string;
          cargo_type: string;
          merchandise_type: string;
          expected_seal_code: string;
          physical_seal_code: string | null;
          received_at: Date | null;
          bolipuertos_payment_ref: string | null;
          sidunea_reference: string | null;
          sidunea_exit_pass_number: string | null;
          planilla84_number: string | null;
          exit_pass_number: string | null;
          status: string;
        }>(
          `SELECT c.siglas, e.correlative AS expediente_correlative,
                  e.vessel_name, e.entry_modality, e.cargo_type,
                  c.merchandise_type, c.expected_seal_code, c.physical_seal_code,
                  c.received_at, c.bolipuertos_payment_ref, c.sidunea_reference,
                  c.sidunea_exit_pass_number, c.planilla84_number, c.exit_pass_number, c.status
           FROM containers c
           INNER JOIN expedientes e ON e.id = c.expediente_id
           WHERE c.siglas = $1 OR c.id::text = $1
           LIMIT 1`,
          [referenceId],
        );
        const r = res.rows[0];
        if (r) {
          if (docType === 'RECEIPT_ACT') {
            return {
              fields: [
                { label: 'Contenedor', value: r.siglas },
                {
                  label: 'Expediente / Buque',
                  value: `${r.expediente_correlative} · ${r.vessel_name}`,
                },
                {
                  label: 'Modalidad / Tipo de Carga',
                  value: `${r.entry_modality === 'VESSEL_SIDE' ? 'Costado de Buque' : 'Transferencia AGD'} / ${r.cargo_type === 'FULL' ? 'Full' : 'Consolidada'}`,
                },
                { label: 'Tipo de Mercancia', value: r.merchandise_type },
                {
                  label: 'Precinto BL / Fisico',
                  value: `${r.expected_seal_code} / ${r.physical_seal_code ?? 'Pendiente'}`,
                },
                {
                  label: 'Soporte Pago Bolipuertos',
                  value: r.bolipuertos_payment_ref ?? 'Pendiente de confirmacion',
                },
                { label: 'Fecha de Recepcion', value: formatDateVe(r.received_at) },
                { label: 'Estatus Actual', value: CONTAINER_STATUS_LABELS[r.status] ?? r.status },
              ],
            };
          }

          return {
            fields: [
              { label: 'Contenedor', value: r.siglas },
              { label: 'Expediente', value: r.expediente_correlative },
              { label: 'Relocalizacion SIDUNEA', value: r.sidunea_reference ?? 'Pendiente' },
              { label: 'Planilla 84', value: r.planilla84_number ?? 'N/A' },
              { label: 'Pase de Salida SIDUNEA', value: r.sidunea_exit_pass_number ?? 'N/A' },
              { label: 'Pase de Salida Interno', value: r.exit_pass_number ?? 'N/A' },
              { label: 'Estatus Actual', value: CONTAINER_STATUS_LABELS[r.status] ?? r.status },
            ],
          };
        }
      }
    } catch {
      // Fallback limpio a metadatos básicos si la consulta no coincide
    }

    return {
      fields: [
        { label: 'Referencia', value: referenceId },
        { label: 'Fecha de Emision', value: formatDateVe(new Date()) },
      ],
    };
  }
}
