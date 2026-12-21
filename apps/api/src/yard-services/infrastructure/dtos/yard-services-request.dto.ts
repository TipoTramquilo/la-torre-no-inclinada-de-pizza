import { z } from 'zod';
import {
  SERVICE_PROVIDER_TYPES,
  SERVICE_SHEET_STATUSES,
  SIGNATURE_ROLES,
} from '@almacen/contracts';

export const CreateServiceSheetRequestSchema = z.strictObject({
  warehouseId: z.uuid().optional(),
  containerId: z.uuid('El ID del contenedor debe ser un UUID válido.'),
  serviceName: z.string().trim().min(3, 'El nombre del servicio es obligatorio.').max(140),
  providerType: z.enum(SERVICE_PROVIDER_TYPES),
  providerName: z.string().trim().min(2, 'El proveedor es obligatorio.').max(140),
  quantity: z.coerce.number().int().positive().default(1),
  unitPriceUsd: z.coerce.number().min(0).default(0),
});

export type CreateServiceSheetRequestDTO = z.infer<typeof CreateServiceSheetRequestSchema>;

export const SignServiceSheetRequestSchema = z.strictObject({
  signatureRole: z.enum(SIGNATURE_ROLES),
});

export type SignServiceSheetRequestDTO = z.infer<typeof SignServiceSheetRequestSchema>;

export const CreateSealingActRequestSchema = z.strictObject({
  warehouseId: z.uuid().optional(),
  containerId: z.uuid('El ID del contenedor debe ser un UUID válido.'),
  previousSealCode: z.string().trim().min(3, 'El precinto anterior es obligatorio.').max(64),
  newSealCode: z.string().trim().min(3, 'El nuevo precinto es obligatorio.').max(64),
  reason: z.string().trim().min(4, 'El motivo del precintaje es obligatorio.').max(240),
});

export type CreateSealingActRequestDTO = z.infer<typeof CreateSealingActRequestSchema>;

export const GetServiceSheetsSchema = z.strictObject({
  warehouseId: z.uuid().optional(),
  status: z.enum(SERVICE_SHEET_STATUSES).optional(),
  sortOrder: z.enum(['desc', 'asc']).default('desc'),
  search: z.string().trim().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  cursor: z.uuid().optional(),
});

export type GetServiceSheetsDTO = z.infer<typeof GetServiceSheetsSchema>;

export const ServiceSheetParamsSchema = z.strictObject({
  sheetId: z.uuid('El ID de la Hoja de Servicios debe ser un UUID válido.'),
});

export type ServiceSheetParamsDTO = z.infer<typeof ServiceSheetParamsSchema>;
