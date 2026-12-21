-- ============================================================
--  0001-core-schema.sql
--  Esquema inicial transversal del Sistema Almacén Logístico (AGD)
--  Sin Redis: auditoría ISO 9001, idempotencia HTTP, tasa BCV y
--  latido del worker viven en PostgreSQL.
-- ============================================================

-- ------------------------------------------------------------
--  1. Almacenes / Sedes (Multi-almacén desde el día 1 — RNF-07)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS warehouses (
  id          UUID PRIMARY KEY,
  code        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------
--  2. Auditoría inmutable ISO 9001 (RNF-05 / RF-04)
--     Append-only: el rol almacen_app solo recibe SELECT e INSERT.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
  id              UUID PRIMARY KEY,
  occurred_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  warehouse_id    UUID NULL REFERENCES warehouses (id),
  actor_type      TEXT NOT NULL CHECK (actor_type IN ('USER', 'SYSTEM')),
  actor_id        UUID NULL,
  actor_role      TEXT NULL,
  action          TEXT NOT NULL,
  resource_type   TEXT NOT NULL,
  resource_id     TEXT NULL,
  outcome         TEXT NOT NULL CHECK (outcome IN ('SUCCESS', 'FAILURE')),
  error_code      TEXT NULL,
  correlation_id  TEXT NULL,
  payload         JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_resource
  ON audit_logs (resource_type, resource_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_warehouse_date
  ON audit_logs (warehouse_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor
  ON audit_logs (actor_id, occurred_at DESC);

-- ------------------------------------------------------------
--  3. Idempotencia HTTP (tablets en patio RNF-02, pagos, preliquidaciones)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS idempotency_keys (
  idempotency_key  TEXT NOT NULL,
  actor_scope      TEXT NOT NULL,
  http_method      TEXT NOT NULL,
  http_path        TEXT NOT NULL,
  request_hash     TEXT NOT NULL,
  status           TEXT NOT NULL CHECK (status IN ('IN_PROGRESS', 'COMPLETED')),
  response_status  INTEGER NULL,
  response_body    JSONB NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at       TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (idempotency_key, actor_scope)
);

CREATE INDEX IF NOT EXISTS idx_idempotency_keys_expires_at
  ON idempotency_keys (expires_at);

-- ------------------------------------------------------------
--  4. Tasa oficial BCV (RF-26 — persistencia en Postgres sin Redis)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS exchange_rates (
  id              UUID PRIMARY KEY,
  currency_pair   TEXT NOT NULL DEFAULT 'USD_VES',
  rate            NUMERIC(18, 6) NOT NULL CHECK (rate > 0),
  source          TEXT NOT NULL DEFAULT 'BCV_DOLARAPI',
  effective_date  DATE NOT NULL,
  fetched_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (currency_pair, effective_date, source)
);

CREATE INDEX IF NOT EXISTS idx_exchange_rates_latest
  ON exchange_rates (currency_pair, effective_date DESC, fetched_at DESC);

-- ------------------------------------------------------------
--  5. Latido del Worker (reemplazo lean de Redis heartbeat)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS worker_heartbeats (
  worker_name   TEXT PRIMARY KEY,
  last_seen_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------
--  Grants DML explícitos para el grupo almacen_app
-- ------------------------------------------------------------
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE warehouses TO almacen_app;
GRANT SELECT, INSERT ON TABLE audit_logs TO almacen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE idempotency_keys TO almacen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE exchange_rates TO almacen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE worker_heartbeats TO almacen_app;
