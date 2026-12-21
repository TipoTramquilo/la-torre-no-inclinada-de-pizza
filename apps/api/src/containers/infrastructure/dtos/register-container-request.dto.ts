import { z } from 'zod';

export const RegisterContainerRequestSchema = z.strictObject({
  warehouseId: z.uuid().optional(),
  expedienteId: z.uuid('El ID del expediente debe ser un UUID válido.'),
  siglas: z
    .string()
    .trim()
    .regex(
      /^[A-Za-z]{4}\d{7}$/,
      'Las siglas deben cumplir el formato ISO (4 letras + 7 dígitos, ej. MSKU1234567).',
    ),
  merchandiseType: z.string().trim().min(2).max(120).optional(),
  expectedSealCode: z.string().trim().min(3, 'El precinto esperado es obligatorio.').max(64),
});

export type RegisterContainerRequestDTO = z.infer<typeof RegisterContainerRequestSchema>;
