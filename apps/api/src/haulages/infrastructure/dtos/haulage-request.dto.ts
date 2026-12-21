import { z } from 'zod';
import { CARRIER_TYPES, HAULAGE_MILESTONES, HAULAGE_STATUSES } from '@almacen/contracts';

export const CreateHaulageRequestSchema = z.strictObject({
  warehouseId: z.uuid().optional(),
  containerId: z.uuid('El ID del contenedor debe ser un UUID válido.'),
  carrierType: z.enum(CARRIER_TYPES),
  carrierName: z
    .string()
    .trim()
    .min(2, 'El nombre de la línea/transportista es obligatorio.')
    .max(140),
  truckPlate: z.string().trim().min(4, 'La placa de la gandola es obligatoria.').max(20),
  driverName: z.string().trim().min(2, 'El nombre del chofer es obligatorio.').max(120),
  origin: z.string().trim().min(2).max(160).default('Bolipuertos — Puerto de La Guaira'),
  scheduledAt: z.iso.datetime({ offset: true }).optional(),
  agreedCostUsd: z.coerce.number().min(0, 'El costo acordado no puede ser negativo.').default(0),
});

export type CreateHaulageRequestDTO = z.infer<typeof CreateHaulageRequestSchema>;

export const AdvanceHaulageMilestoneRequestSchema = z.strictObject({
  milestone: z.enum(HAULAGE_MILESTONES),
});

export type AdvanceHaulageMilestoneRequestDTO = z.infer<
  typeof AdvanceHaulageMilestoneRequestSchema
>;

export const GetHaulagesSchema = z.strictObject({
  warehouseId: z.uuid().optional(),
  carrierType: z.enum(CARRIER_TYPES).optional(),
  status: z.enum(HAULAGE_STATUSES).optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha debe tener formato YYYY-MM-DD.')
    .optional(),
  sortOrder: z.enum(['desc', 'asc']).default('desc'),
  search: z.string().trim().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  cursor: z.uuid().optional(),
});

export type GetHaulagesDTO = z.infer<typeof GetHaulagesSchema>;

export const GetHaulageSettlementSchema = z.strictObject({
  warehouseId: z.uuid().optional(),
  fromDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha inicial debe tener formato YYYY-MM-DD.')
    .optional(),
  toDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha final debe tener formato YYYY-MM-DD.')
    .optional(),
});

export type GetHaulageSettlementDTO = z.infer<typeof GetHaulageSettlementSchema>;

export const HaulageParamsSchema = z.strictObject({
  haulageId: z.uuid('El ID del acarreo debe ser un UUID válido.'),
});

export type HaulageParamsDTO = z.infer<typeof HaulageParamsSchema>;
