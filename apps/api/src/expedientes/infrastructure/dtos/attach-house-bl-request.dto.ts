import { z } from 'zod';

export const AttachHouseBlRequestSchema = z.strictObject({
  houseBlNumber: z.string().trim().min(3, 'El número de House BL es obligatorio.').max(64),
  consigneeName: z.string().trim().min(2, 'El consignatario es obligatorio.').max(160),
  description: z.string().trim().max(240).nullable().optional(),
});

export type AttachHouseBlRequestDTO = z.infer<typeof AttachHouseBlRequestSchema>;
