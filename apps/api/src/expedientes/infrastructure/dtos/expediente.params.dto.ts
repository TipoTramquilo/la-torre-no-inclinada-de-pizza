import { z } from 'zod';

export const ExpedienteParamsSchema = z.strictObject({
  expedienteId: z.uuid('El ID del expediente debe ser un UUID válido.'),
});

export type ExpedienteParamsDTO = z.infer<typeof ExpedienteParamsSchema>;
