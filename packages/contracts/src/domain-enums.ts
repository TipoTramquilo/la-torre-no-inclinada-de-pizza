/**
 * Vocabulario canónico compartido del dominio AGD (Fondo Negro Primero).
 * Fuente de verdad: docs/architecture/ubiquitous-language.md
 */

export const USER_ROLES = [
  'CUSTOMS_AGENT',
  'YARD_STAFF',
  'OPERATIONS',
  'ADMINISTRATION',
  'MANAGEMENT',
  'EXECUTIVE',
] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const ENTRY_MODALITIES = ['VESSEL_SIDE', 'AGD_TRANSFER'] as const;
export type EntryModality = (typeof ENTRY_MODALITIES)[number];

export const CARGO_TYPES = ['FULL', 'CONSOLIDATED'] as const;
export type CargoType = (typeof CARGO_TYPES)[number];

export const CONTAINER_STATUSES = [
  'ON_VESSEL',
  'AT_PORT',
  'IN_HAULAGE',
  'IN_YARD',
  'IN_INSPECTION',
  'RELEASED',
  'WITHDRAWN',
  'LEGAL_ABANDONMENT',
  'CANCELLED',
] as const;

export type ContainerStatus = (typeof CONTAINER_STATUSES)[number];

export const HAULAGE_ORIGINS = ['BOLIPUERTOS', 'OTHER_AGD'] as const;
export type HaulageOrigin = (typeof HAULAGE_ORIGINS)[number];

export const CUSTOMS_CHANNELS = ['GREEN', 'YELLOW', 'RED'] as const;
export type CustomsChannel = (typeof CUSTOMS_CHANNELS)[number];

export interface HealthServiceStatus {
  status: 'ok' | 'unavailable';
  latency_ms?: number;
}

export interface HealthLiveResponse {
  status: 'ok';
}

export interface HealthReadyResponse {
  postgres: HealthServiceStatus;
}

export interface HealthStatusResponse extends HealthReadyResponse {
  worker: HealthServiceStatus;
  exchange_rate: HealthServiceStatus;
}

export interface VersionResponse {
  version: string;
  branch: string;
  environment: string;
  commit: string;
  builtAt: string;
  startedAt: string;
  uptime: string;
}
