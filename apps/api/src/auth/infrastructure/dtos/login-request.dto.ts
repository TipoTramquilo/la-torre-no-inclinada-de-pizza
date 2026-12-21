import { z } from 'zod';

export const LoginRequestSchema = z.strictObject({
  email: z.email('Correo electrónico inválido.'),
  password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres.').max(128),
});

export type LoginRequestDTO = z.infer<typeof LoginRequestSchema>;
