export const IDEMPOTENCY_SQL = {
  FIND_BY_KEY: `
    SELECT
      idempotency_key,
      actor_scope,
      http_method,
      http_path,
      request_hash,
      status,
      response_status,
      response_body,
      expires_at
    FROM idempotency_keys
    WHERE idempotency_key = $1
      AND actor_scope = $2
      AND expires_at > NOW()
  `,
  INSERT_IN_PROGRESS: `
    INSERT INTO idempotency_keys (
      idempotency_key,
      actor_scope,
      http_method,
      http_path,
      request_hash,
      status,
      expires_at
    )
    VALUES ($1, $2, $3, $4, $5, 'IN_PROGRESS', NOW() + ($6 * INTERVAL '1 hour'))
  `,
  MARK_COMPLETED: `
    UPDATE idempotency_keys
    SET status = 'COMPLETED',
        response_status = $3,
        response_body = $4::jsonb
    WHERE idempotency_key = $1
      AND actor_scope = $2
  `,
  DELETE_BY_KEY: `
    DELETE FROM idempotency_keys
    WHERE idempotency_key = $1
      AND actor_scope = $2
  `,
  DELETE_EXPIRED: `
    DELETE FROM idempotency_keys
    WHERE expires_at <= NOW()
  `,
} as const;
