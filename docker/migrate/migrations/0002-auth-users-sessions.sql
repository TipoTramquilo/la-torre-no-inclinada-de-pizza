-- ============================================================
--  0002-auth-users-sessions.sql
--  Usuarios, 6 perfiles AGD (RNF-03) y sesiones con token opaco
--  SHA-256 en PostgreSQL (sin Redis).
-- ============================================================

CREATE TABLE IF NOT EXISTS users (
  id             UUID PRIMARY KEY,
  email          TEXT NOT NULL UNIQUE,
  full_name      TEXT NOT NULL,
  password_hash  TEXT NOT NULL,
  role           TEXT NOT NULL CHECK (
    role IN (
      'CUSTOMS_AGENT',
      'YARD_STAFF',
      'OPERATIONS',
      'ADMINISTRATION',
      'MANAGEMENT',
      'EXECUTIVE'
    )
  ),
  warehouse_id   UUID NULL REFERENCES warehouses (id),
  is_active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_warehouse_role
  ON users (warehouse_id, role);

CREATE TABLE IF NOT EXISTS user_sessions (
  id          UUID PRIMARY KEY,
  user_id     UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL UNIQUE,
  expires_at  TIMESTAMPTZ NOT NULL,
  revoked_at  TIMESTAMPTZ NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id
  ON user_sessions (user_id);

CREATE INDEX IF NOT EXISTS idx_user_sessions_expires_at
  ON user_sessions (expires_at);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE users TO almacen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE user_sessions TO almacen_app;
