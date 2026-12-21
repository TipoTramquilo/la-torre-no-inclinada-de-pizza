import type { Either } from '../../../types';
import type { ErrorData } from '../../../errors';

export type AuditActorType = 'USER' | 'SYSTEM';
export type AuditOutcome = 'SUCCESS' | 'FAILURE';

export interface AuditLogEntry {
  id: string;
  occurredAt: Date;
  warehouseId: string | null;
  actorType: AuditActorType;
  actorId: string | null;
  actorRole: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  outcome: AuditOutcome;
  errorCode: string | null;
  correlationId: string | null;
  payload: Record<string, unknown>;
}

export interface ListAuditLogsFilter {
  warehouseId?: string;
  resourceType?: string;
  action?: string;
  limit?: number;
  cursor?: string;
}

export interface AuditLogsPageResult {
  items: AuditLogEntry[];
  nextCursor: string | null;
  hasMore: boolean;
  limit: number;
}

/**
 * Puerto de persistencia y consulta de trazabilidad ISO 9001 (`audit_logs` en PostgreSQL).
 * Inmutable por contrato: solo admite inserción (append-only) y lectura para auditoría.
 */
export interface IAuditLogRepository {
  record(entry: AuditLogEntry): Promise<Either<ErrorData, void>>;
  findRecent?(filter: ListAuditLogsFilter): Promise<Either<ErrorData, AuditLogsPageResult>>;
}
