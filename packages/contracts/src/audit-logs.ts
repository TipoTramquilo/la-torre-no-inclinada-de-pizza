export interface AuditLogContract {
  id: string;
  occurredAt: string;
  warehouseId: string | null;
  actorType: 'USER' | 'SYSTEM';
  actorId: string | null;
  actorRole: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  outcome: 'SUCCESS' | 'FAILURE';
  errorCode: string | null;
  correlationId: string | null;
}

export interface AuditLogsPageContract {
  items: AuditLogContract[];
  nextCursor: string | null;
  hasMore: boolean;
  limit: number;
}
