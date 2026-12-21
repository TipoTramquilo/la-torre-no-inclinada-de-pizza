import { z } from 'zod';
import { CONTAINER_STATUSES } from '@almacen/contracts';

export const GetContainersSchema = z.strictObject({
  warehouseId: z.uuid().optional(),
  expedienteId: z.uuid().optional(),
  status: z.enum(CONTAINER_STATUSES).optional(),
  search: z.string().trim().max(120).optional(),
});

export type GetContainersDTO = z.infer<typeof GetContainersSchema>;
