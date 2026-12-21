import { z } from 'zod';

export const CreatePortRequestSchema = z.object({
  code: z.string().trim().min(2).max(24).toUpperCase(),
  name: z.string().trim().min(2).max(160),
  city: z.string().trim().max(120).nullable().optional(),
});

export type CreatePortRequestDTO = z.infer<typeof CreatePortRequestSchema>;

export const UpdatePortRequestSchema = z.object({
  code: z.string().trim().min(2).max(24).toUpperCase().optional(),
  name: z.string().trim().min(2).max(160).optional(),
  city: z.string().trim().max(120).nullable().optional(),
  isActive: z.boolean().optional(),
});

export type UpdatePortRequestDTO = z.infer<typeof UpdatePortRequestSchema>;

export const PortIdParamsSchema = z.object({
  portId: z.uuid(),
});

export type PortIdParamsDTO = z.infer<typeof PortIdParamsSchema>;
