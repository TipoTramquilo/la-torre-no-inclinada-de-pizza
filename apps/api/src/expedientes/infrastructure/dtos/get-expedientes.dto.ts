import { z } from 'zod';
import { EXPEDIENTE_STATUSES } from '@almacen/contracts';

export const GetExpedientesSchema = z.strictObject({
  warehouseId: z.uuid().optional(),
  status: z.enum(EXPEDIENTE_STATUSES).optional(),
  sortOrder: z.enum(['desc', 'asc']).default('desc'),
  search: z.string().trim().max(120).optional(),
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

export type GetExpedientesDTO = z.infer<typeof GetExpedientesSchema>;

export const GetConsolidatedContainersSchema = z.strictObject({
  warehouseId: z.uuid().optional(),
  vesselName: z.string().trim().min(1).max(140),
  voyageNumber: z.string().trim().min(1).max(60),
});

export type GetConsolidatedContainersDTO = z.infer<typeof GetConsolidatedContainersSchema>;
