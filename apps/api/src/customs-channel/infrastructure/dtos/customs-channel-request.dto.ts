import { z } from 'zod';
import { CUSTOMS_CHANNELS } from '@almacen/contracts';

export const AssignCustomsChannelRequestSchema = z.strictObject({
  channel: z.enum(CUSTOMS_CHANNELS),
});

export type AssignCustomsChannelRequestDTO = z.infer<typeof AssignCustomsChannelRequestSchema>;

export const CreatePositioningBatchRequestSchema = z.strictObject({
  warehouseId: z.uuid().optional(),
  scheduledFor: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha debe tener formato YYYY-MM-DD.'),
  sourceFileName: z.string().trim().max(180).nullable().optional(),
  siglasList: z
    .array(z.string().trim().min(4).max(20))
    .min(1, 'Debe incluir al menos una sigla de contenedor de la lista SENIAT.')
    .max(500),
});

export type CreatePositioningBatchRequestDTO = z.infer<typeof CreatePositioningBatchRequestSchema>;

export const GetPositioningBatchesSchema = z.strictObject({
  warehouseId: z.uuid().optional(),
  scheduledFor: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha debe tener formato YYYY-MM-DD.')
    .optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  cursor: z.uuid().optional(),
});

export type GetPositioningBatchesDTO = z.infer<typeof GetPositioningBatchesSchema>;

export const PositioningBatchParamsSchema = z.strictObject({
  batchId: z.uuid('El ID del lote debe ser un UUID válido.'),
});

export type PositioningBatchParamsDTO = z.infer<typeof PositioningBatchParamsSchema>;

export const ImportPositioningFileRequestSchema = z.strictObject({
  warehouseId: z.uuid().optional(),
  scheduledFor: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha debe tener formato YYYY-MM-DD.'),
  fileName: z.string().trim().min(3, 'El nombre del archivo es obligatorio.').max(180),
  contentBase64: z.string().min(4, 'El contenido del archivo es obligatorio.').max(16_000_000),
});

export type ImportPositioningFileRequestDTO = z.infer<typeof ImportPositioningFileRequestSchema>;
