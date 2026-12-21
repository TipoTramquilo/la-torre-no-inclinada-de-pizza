import { z } from 'zod';

export const ReceiveContainerRequestSchema = z.strictObject({
  observedSiglas: z.string().trim().min(4, 'Las siglas observadas son obligatorias.').max(20),
  observedSealCode: z.string().trim().min(3, 'El precinto físico observado es obligatorio.').max(64),
  yardSlot: z.string().trim().min(2, 'La ubicación en patio es obligatoria.').max(32),
  notes: z.string().trim().max(300).nullable().optional(),
});

export type ReceiveContainerRequestDTO = z.infer<typeof ReceiveContainerRequestSchema>;
