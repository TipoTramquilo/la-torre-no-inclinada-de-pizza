import { z } from 'zod';
import { EXPEDIENTE_STATUSES } from '@almacen/contracts';

export const GetExpedientesSchema = z.strictObject({
  warehouseId: z.uuid().optional(),
  status: z.enum(EXPEDIENTE_STATUSES).optional(),
  search: z.string().trim().max(120).optional(),
});

export type GetExpedientesDTO = z.infer<typeof GetExpedientesSchema>;
