import { z } from 'zod';

export const CreateWarehouseRequestSchema = z.strictObject({
  code: z
    .string()
    .trim()
    .min(2, 'El código del almacén debe tener al menos 2 caracteres.')
    .max(24)
    .regex(/^[A-Za-z0-9_-]+$/, 'El código solo admite letras, números, guion y guion bajo.'),
  name: z.string().trim().min(3, 'El nombre del almacén es obligatorio.').max(120),
});

export type CreateWarehouseRequestDTO = z.infer<typeof CreateWarehouseRequestSchema>;
