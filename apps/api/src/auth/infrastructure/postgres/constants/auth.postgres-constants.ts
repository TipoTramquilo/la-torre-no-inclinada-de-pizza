export const AUTH_SQL = {
  FIND_USER_BY_EMAIL: `
    SELECT id, email, full_name, password_hash, role, warehouse_id, is_active, created_at
    FROM users
    WHERE email = $1
  `,
  FIND_USER_BY_ID: `
    SELECT id, email, full_name, password_hash, role, warehouse_id, is_active, created_at
    FROM users
    WHERE id = $1
  `,
  LIST_USERS: `
    SELECT id, email, full_name, password_hash, role, warehouse_id, is_active, created_at
    FROM users
    ORDER BY created_at DESC
  `,
  INSERT_USER: `
    INSERT INTO users (id, email, full_name, password_hash, role, warehouse_id)
    VALUES ($1, $2, $3, $4, $5, $6)
    RETURNING id, email, full_name, password_hash, role, warehouse_id, is_active, created_at
  `,
  INSERT_SESSION: `
    INSERT INTO user_sessions (id, user_id, token_hash, expires_at)
    VALUES ($1, $2, $3, $4)
  `,
  FIND_ACTIVE_USER_BY_TOKEN_HASH: `
    SELECT u.id, u.email, u.full_name, u.password_hash, u.role, u.warehouse_id, u.is_active, u.created_at
    FROM user_sessions s
    INNER JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = $1
      AND s.revoked_at IS NULL
      AND s.expires_at > NOW()
      AND u.is_active = TRUE
  `,
  REVOKE_SESSION_BY_TOKEN_HASH: `
    UPDATE user_sessions
    SET revoked_at = NOW()
    WHERE token_hash = $1
      AND revoked_at IS NULL
  `,
} as const;
