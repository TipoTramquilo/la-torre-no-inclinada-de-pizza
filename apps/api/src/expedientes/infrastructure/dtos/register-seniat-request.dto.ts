import { z } from 'zod';

export const RegisterSeniatRequestSchema = z.strictObject({
  seniatRequestNumber: z
    .string()
    .trim()
    .min(3, 'El número de trámite SENIAT es obligatorio.')
    .max(64),
});

export type RegisterSeniatRequestDTO = z.infer<typeof RegisterSeniatRequestSchema>;
