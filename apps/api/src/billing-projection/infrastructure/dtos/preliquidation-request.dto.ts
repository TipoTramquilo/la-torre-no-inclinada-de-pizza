import { z } from 'zod';
import { PRELIQUIDATION_STATUSES } from '@almacen/contracts';

export const GeneratePreliquidationRequestSchema = z.strictObject({
  warehouseId: z.uuid().optional(),
  containerId: z.uuid('El ID del contenedor debe ser un UUID válido.'),
  storageUsd: z.coerce.number().min(0).default(0),
  extraStorageUsd: z.coerce.number().min(0).default(0),
  servicesUsd: z.coerce.number().min(0).default(0),
  bolipuertosUsd: z.coerce.number().min(0).default(0),
  discountUsd: z.coerce.number().min(0).default(0),
});

export type GeneratePreliquidationRequestDTO = z.infer<typeof GeneratePreliquidationRequestSchema>;

export const SettlePreliquidationRequestSchema = z.strictObject({
  paymentReference: z.string().trim().min(3, 'La referencia de pago es obligatoria.').max(64),
});

export type SettlePreliquidationRequestDTO = z.infer<typeof SettlePreliquidationRequestSchema>;

export const GetPreliquidationsSchema = z.strictObject({
  warehouseId: z.uuid().optional(),
  status: z.enum(PRELIQUIDATION_STATUSES).optional(),
  sortOrder: z.enum(['desc', 'asc']).default('desc'),
  search: z.string().trim().max(120).optional(),
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type GetPreliquidationsDTO = z.infer<typeof GetPreliquidationsSchema>;

export const PreliquidationParamsSchema = z.strictObject({
  preliquidationId: z.uuid('El ID de la preliquidación debe ser un UUID válido.'),
});

export type PreliquidationParamsDTO = z.infer<typeof PreliquidationParamsSchema>;
