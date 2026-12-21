export const AUDIT_LOG_SQL = {
  INSERT: `
    INSERT INTO audit_logs (
      id,
      occurred_at,
      warehouse_id,
      actor_type,
      actor_id,
      actor_role,
      action,
      resource_type,
      resource_id,
      outcome,
      error_code,
      correlation_id,
      payload
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb)
  `,
  FIND_RECENT: `
    SELECT
      id,
      occurred_at,
      warehouse_id,
      actor_type,
      actor_id,
      actor_role,
      action,
      resource_type,
      resource_id,
      outcome,
      error_code,
      correlation_id,
      payload
    FROM audit_logs
    WHERE ($1::uuid IS NULL OR warehouse_id = $1)
      AND ($2::text IS NULL OR resource_type = $2)
      AND ($3::text IS NULL OR action = $3)
      AND ($4::uuid IS NULL OR id < $4)
    ORDER BY id DESC
    LIMIT $5
  `,
} as const;
