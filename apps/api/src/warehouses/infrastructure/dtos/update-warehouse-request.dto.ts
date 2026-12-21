import { z } from 'zod';

export const UpdateWarehouseRequestSchema = z.object({
  code: z.string().trim().min(2).max(24).toUpperCase().optional(),
  name: z.string().trim().min(2).max(160).optional(),
  isActive: z.boolean().optional(),
});

export type UpdateWarehouseRequestDTO = z.infer<typeof UpdateWarehouseRequestSchema>;

export const WarehouseIdParamsSchema = z.object({
  warehouseId: z.uuid(),
});

export type WarehouseIdParamsDTO = z.infer<typeof WarehouseIdParamsSchema>;
