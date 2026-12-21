import { z } from 'zod';
import { USER_ROLES } from '@almacen/contracts';

export const CreateUserRequestSchema = z.strictObject({
  email: z.email('Correo electrónico inválido.'),
  fullName: z.string().trim().min(2, 'El nombre completo es obligatorio.').max(120),
  password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres.').max(128),
  role: z.enum(USER_ROLES),
  warehouseId: z.uuid().nullable().default(null),
});

export type CreateUserRequestDTO = z.infer<typeof CreateUserRequestSchema>;
