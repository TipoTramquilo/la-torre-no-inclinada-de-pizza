import { z } from 'zod';

export const IssueExitPassRequestSchema = z.strictObject({
  planilla84Number: z.string().trim().min(3, 'El número de Planilla 84 es obligatorio.').max(64),
  siduneaExitPassNumber: z
    .string()
    .trim()
    .min(3, 'El número de Pase de Salida SIDUNEA es obligatorio.')
    .max(64)
    .optional(),
  exitPassNumber: z
    .string()
    .trim()
    .min(3, 'El número de Pase de Salida interno es obligatorio.')
    .max(64),
});

export type IssueExitPassRequestDTO = z.infer<typeof IssueExitPassRequestSchema>;
