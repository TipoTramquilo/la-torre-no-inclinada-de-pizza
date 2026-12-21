import { z } from 'zod';
import { CONTAINER_STATUSES } from '@almacen/contracts';

export const GetContainersSchema = z.strictObject({
  warehouseId: z.uuid().optional(),
  expedienteId: z.uuid().optional(),
  status: z.enum(CONTAINER_STATUSES).optional(),
  search: z.string().trim().max(120).optional(),
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type GetContainersDTO = z.infer<typeof GetContainersSchema>;
