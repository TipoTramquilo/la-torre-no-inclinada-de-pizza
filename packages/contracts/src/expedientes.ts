import type { CargoType, EntryModality } from './domain-enums';

export const EXPEDIENTE_STATUSES = [
  'OPEN',
  'CONSOLIDATED',
  'SENIAT_SUBMITTED',
  'IN_OPERATION',
  'CLOSED',
  'CANCELLED',
] as const;

export type ExpedienteStatus = (typeof EXPEDIENTE_STATUSES)[number];

export interface HouseBlContract {
  id: string;
  expedienteId: string;
  houseBlNumber: string;
  consigneeName: string;
  description: string | null;
  createdAt: string;
}

export interface ExpedienteContract {
  id: string;
  warehouseId: string;
  correlative: string;
  masterBl: string;
  vesselName: string;
  voyageNumber: string;
  shippingLine: string;
  entryModality: EntryModality | null;
  cargoType: CargoType;
  customsAgentId: string | null;
  consigneeName: string;
  seniatRequestNumber: string | null;
  status: ExpedienteStatus;
  houseBlsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ExpedienteDetailContract extends ExpedienteContract {
  houseBls: HouseBlContract[];
}

export interface ExpedientesPageSummaryContract {
  total: number;
  open: number;
  seniatSubmitted: number;
  consolidated: number;
}

export interface ExpedientesPageContract {
  items: ExpedienteContract[];
  nextCursor: string | null;
  hasMore: boolean;
  summary: ExpedientesPageSummaryContract | null;
}

export interface ConsolidatedRequestGroupContract {
  vesselName: string;
  voyageNumber: string;
  shippingLine: string;
  expedientesCount: number;
  containersCount: number;
}

export interface ConsolidatedContainerItemContract {
  expedienteId: string;
  correlative: string;
  masterBl: string;
  consigneeName: string;
  cargoType: CargoType;
  seniatRequestNumber: string | null;
  containerId: string | null;
  siglas: string | null;
  expectedSealCode: string | null;
  containerStatus: string | null;
}
