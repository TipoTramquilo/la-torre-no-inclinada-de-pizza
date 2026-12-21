import { z } from 'zod';
import {
  SERVICE_PROVIDER_TYPES,
  SERVICE_SHEET_STATUSES,
  SIGNATURE_ROLES,
} from '@almacen/contracts';

export const GetYardServiceCatalogSchema = z.strictObject({
  warehouseId: z.uuid().optional(),
  includeInactive: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((v) => v === true || v === 'true')
    .optional(),
});

export type GetYardServiceCatalogDTO = z.infer<typeof GetYardServiceCatalogSchema>;

export const CreateYardServiceCatalogItemRequestSchema = z.strictObject({
  warehouseId: z.uuid().optional(),
  code: z.string().trim().min(2, 'El código debe tener al menos 2 caracteres.').max(40),
  name: z.string().trim().min(3, 'El nombre del servicio es obligatorio.').max(160),
  providerType: z.enum(SERVICE_PROVIDER_TYPES),
  defaultProviderName: z
    .string()
    .trim()
    .min(2, 'El proveedor por defecto es obligatorio.')
    .max(140),
  priceUsd: z.coerce.number().min(0, 'El precio en USD no puede ser negativo.'),
});

export type CreateYardServiceCatalogItemRequestDTO = z.infer<
  typeof CreateYardServiceCatalogItemRequestSchema
>;

export const UpdateYardServiceCatalogItemRequestSchema = z.strictObject({
  code: z.string().trim().min(2).max(40).optional(),
  name: z.string().trim().min(3).max(160).optional(),
  providerType: z.enum(SERVICE_PROVIDER_TYPES).optional(),
  defaultProviderName: z.string().trim().min(2).max(140).optional(),
  priceUsd: z.coerce.number().min(0).optional(),
  isActive: z.boolean().optional(),
});

export type UpdateYardServiceCatalogItemRequestDTO = z.infer<
  typeof UpdateYardServiceCatalogItemRequestSchema
>;

export const YardServiceCatalogParamsSchema = z.strictObject({
  serviceId: z.uuid('El ID del servicio del catálogo debe ser un UUID válido.'),
});

export type YardServiceCatalogParamsDTO = z.infer<typeof YardServiceCatalogParamsSchema>;

export const CreateServiceSheetRequestSchema = z.strictObject({
  warehouseId: z.uuid().optional(),
  containerId: z.uuid('El ID del contenedor debe ser un UUID válido.'),
  catalogServiceId: z.uuid('Debe seleccionar un servicio válido del catálogo.'),
  quantity: z.coerce.number().int().positive().default(1),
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
