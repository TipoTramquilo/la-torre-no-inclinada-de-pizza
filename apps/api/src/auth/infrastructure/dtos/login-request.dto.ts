import { z } from 'zod';

export const LoginRequestSchema = z.strictObject({
  email: z.email('Correo electrónico inválido.'),
  password: z.string().min(1, 'Ingresa tu contraseña.').max(128),
});

export type LoginRequestDTO = z.infer<typeof LoginRequestSchema>;
