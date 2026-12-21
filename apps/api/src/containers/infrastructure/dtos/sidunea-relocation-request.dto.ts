import { z } from 'zod';

export const SiduneaRelocationRequestSchema = z.strictObject({
  siduneaReference: z.string().trim().min(3, 'La referencia SIDUNEA es obligatoria.').max(64),
});

export type SiduneaRelocationRequestDTO = z.infer<typeof SiduneaRelocationRequestSchema>;
