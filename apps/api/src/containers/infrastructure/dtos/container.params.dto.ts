import { z } from 'zod';

export const ContainerParamsSchema = z.strictObject({
  containerId: z.uuid('El ID del contenedor debe ser un UUID válido.'),
});

export type ContainerParamsDTO = z.infer<typeof ContainerParamsSchema>;
