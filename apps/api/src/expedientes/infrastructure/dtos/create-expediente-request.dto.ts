import { z } from 'zod';
import { CARGO_TYPES, ENTRY_MODALITIES } from '@almacen/contracts';

export const CreateExpedienteRequestSchema = z.strictObject({
  warehouseId: z.uuid('El identificador del almacén debe ser un UUID válido.').optional(),
  masterBl: z.string().trim().min(3, 'El Master BL es obligatorio.').max(64),
  vesselName: z.string().trim().min(2, 'El nombre del buque es obligatorio.').max(120),
  voyageNumber: z.string().trim().min(1, 'El número de viaje es obligatorio.').max(40),
  shippingLine: z.string().trim().min(2, 'La naviera es obligatoria.').max(120),
  entryModality: z.enum(ENTRY_MODALITIES).nullable().optional(),
  cargoType: z.enum(CARGO_TYPES),
  consigneeName: z.string().trim().min(2, 'El consignatario es obligatorio.').max(160),
});

export type CreateExpedienteRequestDTO = z.infer<typeof CreateExpedienteRequestSchema>;
