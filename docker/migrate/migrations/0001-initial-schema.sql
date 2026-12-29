-- ============================================================
--  0001-initial-schema.sql
--  Esquema unificado (squashed) del Sistema Almacén Logístico (AGD)
--  Orden: Extensiones -> Secuencias -> Tablas -> Índices -> Permisos
-- ============================================================

-- ============================================================
--  1. Extensiones
-- ============================================================
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ============================================================
--  2. Secuencias
-- ============================================================
CREATE SEQUENCE IF NOT EXISTS expediente_correlative_seq START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS service_sheet_correlative_seq START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS preliquidation_correlative_seq START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS exit_pass_correlative_seq START WITH 1 INCREMENT BY 1;

-- ============================================================
--  3. Tablas
-- ============================================================
CREATE TABLE IF NOT EXISTS warehouses (
  id          UUID PRIMARY KEY,
  code        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

CREATE TABLE IF NOT EXISTS exchange_rates (
  id              UUID PRIMARY KEY,
  currency_pair   TEXT NOT NULL DEFAULT 'USD_VES',
  rate            NUMERIC(18, 6) NOT NULL CHECK (rate > 0),
  source          TEXT NOT NULL DEFAULT 'BCV_DOLARAPI',
  effective_date  DATE NOT NULL,
  fetched_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (currency_pair, effective_date, source)
);

CREATE TABLE IF NOT EXISTS worker_heartbeats (
  worker_name   TEXT PRIMARY KEY,
  last_seen_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

CREATE TABLE IF NOT EXISTS user_sessions (
  id          UUID PRIMARY KEY,
  user_id     UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL UNIQUE,
  expires_at  TIMESTAMPTZ NOT NULL,
  revoked_at  TIMESTAMPTZ NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS expedientes (
  id                     UUID PRIMARY KEY,
  warehouse_id           UUID NOT NULL REFERENCES warehouses (id),
  correlative            TEXT NOT NULL UNIQUE,
  master_bl              TEXT NOT NULL,
  vessel_name            TEXT NOT NULL,
  voyage_number          TEXT NOT NULL,
  shipping_line          TEXT NOT NULL,
  entry_modality         TEXT NULL CHECK (entry_modality IN ('VESSEL_SIDE', 'AGD_TRANSFER')),
  cargo_type             TEXT NOT NULL CHECK (cargo_type IN ('FULL', 'CONSOLIDATED')),
  customs_agent_id       UUID NULL REFERENCES users (id),
  consignee_name         TEXT NOT NULL,
  seniat_request_number  TEXT NULL,
  status                 TEXT NOT NULL DEFAULT 'OPEN' CHECK (
    status IN ('OPEN', 'CONSOLIDATED', 'SENIAT_SUBMITTED', 'IN_OPERATION', 'CLOSED', 'CANCELLED')
  ),
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (warehouse_id, master_bl)
);

CREATE TABLE IF NOT EXISTS expediente_house_bls (
  id               UUID PRIMARY KEY,
  expediente_id    UUID NOT NULL REFERENCES expedientes (id) ON DELETE CASCADE,
  house_bl_number  TEXT NOT NULL,
  consignee_name   TEXT NOT NULL,
  description      TEXT NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (expediente_id, house_bl_number)
);

CREATE TABLE IF NOT EXISTS containers (
  id                       UUID PRIMARY KEY,
  warehouse_id             UUID NOT NULL REFERENCES warehouses (id),
  expediente_id            UUID NOT NULL REFERENCES expedientes (id) ON DELETE RESTRICT,
  siglas                   TEXT NOT NULL,
  merchandise_type         TEXT NOT NULL DEFAULT 'GENERAL',
  expected_seal_code       TEXT NOT NULL,
  physical_seal_code       TEXT NULL,
  status                   TEXT NOT NULL DEFAULT 'AT_PORT' CHECK (
    status IN (
      'ON_VESSEL',
      'AT_PORT',
      'IN_HAULAGE',
      'IN_YARD',
      'IN_INSPECTION',
      'RELEASED',
      'WITHDRAWN',
      'LEGAL_ABANDONMENT',
      'CANCELLED'
    )
  ),
  customs_channel          TEXT NULL CHECK (customs_channel IN ('GREEN', 'YELLOW', 'RED')),
  received_at              TIMESTAMPTZ NULL,
  over_free_days_alerted_at TIMESTAMPTZ NULL,
  sidunea_relocated_at     TIMESTAMPTZ NULL,
  sidunea_reference        TEXT NULL,
  sidunea_exit_pass_number TEXT NULL,
  planilla84_number        TEXT NULL,
  exit_pass_number         TEXT NULL,
  withdrawn_at             TIMESTAMPTZ NULL,
  cancelled_at             TIMESTAMPTZ NULL,
  cancellation_reason      TEXT NULL,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (expediente_id, siglas)
);

CREATE TABLE IF NOT EXISTS receipt_discrepancies (
  id                  UUID PRIMARY KEY,
  warehouse_id        UUID NOT NULL REFERENCES warehouses (id),
  container_id        UUID NOT NULL REFERENCES containers (id) ON DELETE CASCADE,
  expected_siglas     TEXT NOT NULL,
  observed_siglas     TEXT NOT NULL,
  expected_seal_code  TEXT NOT NULL,
  observed_seal_code  TEXT NOT NULL,
  notes               TEXT NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS haulages (
  id                  UUID PRIMARY KEY,
  warehouse_id        UUID NOT NULL REFERENCES warehouses (id),
  container_id        UUID NOT NULL REFERENCES containers (id) ON DELETE RESTRICT,
  carrier_type        TEXT NOT NULL CHECK (carrier_type IN ('OWN', 'THIRD_PARTY')),
  carrier_name        TEXT NOT NULL,
  truck_plate         TEXT NOT NULL,
  driver_name         TEXT NOT NULL,
  origin              TEXT NOT NULL DEFAULT 'Bolipuertos — Puerto de La Guaira' CHECK (LENGTH(TRIM(origin)) > 0),
  scheduled_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  agreed_cost_usd     NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (agreed_cost_usd >= 0),
  status              TEXT NOT NULL DEFAULT 'SCHEDULED' CHECK (
    status IN ('SCHEDULED', 'DEPARTED', 'LOADED', 'RETURNING', 'ARRIVED_AT_YARD')
  ),
  departed_at         TIMESTAMPTZ NULL,
  loaded_at           TIMESTAMPTZ NULL,
  returning_at        TIMESTAMPTZ NULL,
  arrived_at_yard_at  TIMESTAMPTZ NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS yard_service_catalog (
  id                     UUID PRIMARY KEY,
  warehouse_id           UUID NOT NULL REFERENCES warehouses (id),
  code                   TEXT NOT NULL,
  name                   TEXT NOT NULL,
  provider_type          TEXT NOT NULL CHECK (provider_type IN ('OWN', 'THIRD_PARTY')),
  default_provider_name  TEXT NOT NULL,
  price_usd              NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (price_usd >= 0),
  is_active              BOOLEAN NOT NULL DEFAULT TRUE,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at             TIMESTAMPTZ NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_yard_service_catalog_warehouse_code
  ON yard_service_catalog (warehouse_id, code)
  WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS service_sheets (
  id                   UUID PRIMARY KEY,
  warehouse_id         UUID NOT NULL REFERENCES warehouses (id),
  container_id         UUID NOT NULL REFERENCES containers (id) ON DELETE RESTRICT,
  sheet_number         TEXT NOT NULL UNIQUE,
  status               TEXT NOT NULL DEFAULT 'OPEN' CHECK (
    status IN ('OPEN', 'PARTIALLY_SIGNED', 'SIGNED')
  ),
  signed_by_seniat_at  TIMESTAMPTZ NULL,
  signed_by_agent_at   TIMESTAMPTZ NULL,
  signed_by_yard_at    TIMESTAMPTZ NULL,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS service_sheet_items (
  id                   UUID PRIMARY KEY,
  sheet_id             UUID NOT NULL REFERENCES service_sheets (id) ON DELETE CASCADE,
  catalog_service_id   UUID NULL REFERENCES yard_service_catalog (id) ON DELETE RESTRICT,
  service_name         TEXT NOT NULL,
  provider_type        TEXT NOT NULL CHECK (provider_type IN ('OWN', 'THIRD_PARTY')),
  provider_name        TEXT NOT NULL,
  quantity             INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price_usd       NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (unit_price_usd >= 0),
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sealing_acts (
  id                  UUID PRIMARY KEY,
  warehouse_id        UUID NOT NULL REFERENCES warehouses (id),
  container_id        UUID NOT NULL REFERENCES containers (id) ON DELETE RESTRICT,
  previous_seal_code  TEXT NOT NULL,
  new_seal_code       TEXT NOT NULL,
  reason              TEXT NOT NULL,
  issued_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS preliquidations (
  id                  UUID PRIMARY KEY,
  warehouse_id        UUID NOT NULL REFERENCES warehouses (id),
  container_id        UUID NOT NULL REFERENCES containers (id) ON DELETE RESTRICT,
  correlative         TEXT NOT NULL UNIQUE,
  storage_usd         NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (storage_usd >= 0),
  extra_storage_usd   NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (extra_storage_usd >= 0),
  services_usd        NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (services_usd >= 0),
  discount_usd        NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_usd >= 0),
  total_usd           NUMERIC(12, 2) NOT NULL CHECK (total_usd >= 0),
  exchange_rate_bcv   NUMERIC(18, 6) NOT NULL CHECK (exchange_rate_bcv > 0),
  exchange_rate_date  DATE NOT NULL,
  total_ves           NUMERIC(16, 2) NOT NULL CHECK (total_ves >= 0),
  status              TEXT NOT NULL DEFAULT 'ISSUED' CHECK (
    status IN ('DRAFT', 'ISSUED', 'SETTLED', 'CANCELLED')
  ),
  payment_reference   TEXT NULL,
  settled_at          TIMESTAMPTZ NULL,
  cancelled_at        TIMESTAMPTZ NULL,
  cancellation_reason TEXT NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS positioning_batches (
  id                UUID PRIMARY KEY,
  warehouse_id      UUID NOT NULL REFERENCES warehouses (id),
  scheduled_for     DATE NOT NULL,
  source_file_name  TEXT NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS positioning_items (
  id            UUID PRIMARY KEY,
  batch_id      UUID NOT NULL REFERENCES positioning_batches (id) ON DELETE CASCADE,
  siglas        TEXT NOT NULL,
  container_id  UUID NULL REFERENCES containers (id) ON DELETE SET NULL,
  match_status  TEXT NOT NULL CHECK (match_status IN ('MATCHED_IN_YARD', 'NOT_IN_YARD')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS expediente_attachments (
  id             UUID PRIMARY KEY,
  warehouse_id   UUID NOT NULL REFERENCES warehouses (id),
  expediente_id  UUID NOT NULL REFERENCES expedientes (id) ON DELETE CASCADE,
  document_kind  TEXT NOT NULL CHECK (document_kind IN ('LETTER', 'MASTER_BL', 'HOUSE_BL', 'OTHER')),
  file_name      TEXT NOT NULL,
  mime_type      TEXT NOT NULL,
  size_bytes     INTEGER NOT NULL CHECK (size_bytes > 0),
  storage_key    TEXT NOT NULL,
  uploaded_by    UUID NULL REFERENCES users (id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tariff_rates (
  id            UUID PRIMARY KEY,
  warehouse_id  UUID NOT NULL REFERENCES warehouses (id),
  code          TEXT NOT NULL,
  name          TEXT NOT NULL,
  kind          TEXT NOT NULL DEFAULT 'OTHER' CHECK (kind IN ('STORAGE_BASE', 'STORAGE_EXTRA_DAY', 'OTHER')),
  price_usd     NUMERIC(12, 2) NOT NULL CHECK (price_usd >= 0),
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at    TIMESTAMPTZ NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_tariff_rates_warehouse_code
  ON tariff_rates (warehouse_id, code)
  WHERE deleted_at IS NULL;

-- ============================================================
--  4. Índices
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_audit_logs_resource
  ON audit_logs (resource_type, resource_id, occurred_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS uq_preliquidations_active_container
  ON preliquidations (container_id)
  WHERE status IN ('ISSUED', 'SETTLED');

CREATE UNIQUE INDEX IF NOT EXISTS uq_haulages_container
  ON haulages (container_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_service_sheets_open_container
  ON service_sheets (container_id)
  WHERE status <> 'SIGNED';

CREATE UNIQUE INDEX IF NOT EXISTS uq_positioning_batches_warehouse_date
  ON positioning_batches (warehouse_id, scheduled_for);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor
  ON audit_logs (actor_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_idempotency_keys_expires_at
  ON idempotency_keys (expires_at);

CREATE INDEX IF NOT EXISTS idx_exchange_rates_latest
  ON exchange_rates (currency_pair, effective_date DESC, fetched_at DESC);

CREATE INDEX IF NOT EXISTS idx_users_warehouse_role
  ON users (warehouse_id, role);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id
  ON user_sessions (user_id);

CREATE INDEX IF NOT EXISTS idx_user_sessions_expires_at
  ON user_sessions (expires_at);

CREATE INDEX IF NOT EXISTS idx_expedientes_customs_agent
  ON expedientes (customs_agent_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_expedientes_vessel_voyage
  ON expedientes (warehouse_id, vessel_name, voyage_number);

CREATE INDEX IF NOT EXISTS idx_expediente_house_bls_expediente
  ON expediente_house_bls (expediente_id);

CREATE INDEX IF NOT EXISTS idx_containers_warehouse_status
  ON containers (warehouse_id, status, received_at);

CREATE INDEX IF NOT EXISTS idx_containers_expediente
  ON containers (expediente_id);

CREATE INDEX IF NOT EXISTS idx_containers_siglas
  ON containers (siglas);

CREATE INDEX IF NOT EXISTS idx_receipt_discrepancies_container
  ON receipt_discrepancies (container_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_haulages_warehouse_status
  ON haulages (warehouse_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_haulages_container
  ON haulages (container_id);

CREATE INDEX IF NOT EXISTS idx_haulages_carrier_date
  ON haulages (warehouse_id, carrier_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_service_sheets_warehouse_status
  ON service_sheets (warehouse_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_service_sheets_container
  ON service_sheets (container_id);

CREATE INDEX IF NOT EXISTS idx_service_sheets_catalog_service
  ON service_sheets (catalog_service_id);

CREATE INDEX IF NOT EXISTS idx_sealing_acts_container
  ON sealing_acts (container_id, issued_at DESC);

CREATE INDEX IF NOT EXISTS idx_preliquidations_warehouse_status
  ON preliquidations (warehouse_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_preliquidations_container
  ON preliquidations (container_id);

CREATE INDEX IF NOT EXISTS idx_positioning_batches_warehouse_date
  ON positioning_batches (warehouse_id, scheduled_for DESC);

CREATE INDEX IF NOT EXISTS idx_positioning_items_batch
  ON positioning_items (batch_id);

CREATE INDEX IF NOT EXISTS idx_expediente_attachments_expediente
  ON expediente_attachments (expediente_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_tariff_rates_warehouse
  ON tariff_rates (warehouse_id, is_active);

CREATE INDEX IF NOT EXISTS idx_expedientes_warehouse_id_desc
  ON expedientes (warehouse_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_expedientes_search_trgm
  ON expedientes USING gin (
    (correlative || ' ' || master_bl || ' ' || consignee_name || ' ' || vessel_name) gin_trgm_ops
  );

CREATE INDEX IF NOT EXISTS idx_containers_warehouse_id_desc
  ON containers (warehouse_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_containers_search_trgm
  ON containers USING gin (
    (siglas || ' ' || expected_seal_code) gin_trgm_ops
  );

CREATE INDEX IF NOT EXISTS idx_containers_abandonment_check
  ON containers (received_at)
  WHERE status IN ('IN_YARD', 'IN_INSPECTION') AND received_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_containers_over_free_days_alert
  ON containers (received_at)
  WHERE status IN ('IN_YARD', 'IN_INSPECTION')
    AND received_at IS NOT NULL
    AND over_free_days_alerted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_yard_service_catalog_warehouse
  ON yard_service_catalog (warehouse_id, is_active, provider_type);

CREATE INDEX IF NOT EXISTS idx_preliquidations_warehouse_id_desc
  ON preliquidations (warehouse_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_preliquidations_search_trgm
  ON preliquidations USING gin (
    (correlative || ' ' || COALESCE(payment_reference, '')) gin_trgm_ops
  );

CREATE INDEX IF NOT EXISTS idx_preliquidations_revenue_cover
  ON preliquidations (warehouse_id) INCLUDE (total_usd)
  WHERE status IN ('ISSUED', 'SETTLED');

CREATE INDEX IF NOT EXISTS idx_haulages_third_party_cover
  ON haulages (warehouse_id) INCLUDE (agreed_cost_usd)
  WHERE carrier_type = 'THIRD_PARTY';

CREATE INDEX IF NOT EXISTS idx_service_sheets_third_party_cover
  ON service_sheets (warehouse_id) INCLUDE (quantity, unit_price_usd)
  WHERE provider_type = 'THIRD_PARTY';

CREATE INDEX IF NOT EXISTS idx_haulages_warehouse_id_desc
  ON haulages (warehouse_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_service_sheets_warehouse_id_desc
  ON service_sheets (warehouse_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_positioning_batches_warehouse_id_desc
  ON positioning_batches (warehouse_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_warehouse_id_desc
  ON audit_logs (warehouse_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_resource_id_desc
  ON audit_logs (resource_type, id DESC);

CREATE INDEX IF NOT EXISTS idx_expedientes_warehouse_status_cargo
  ON expedientes (warehouse_id, status, cargo_type);

CREATE INDEX IF NOT EXISTS idx_receipt_discrepancies_warehouse_container
  ON receipt_discrepancies (warehouse_id, container_id);

CREATE INDEX IF NOT EXISTS idx_expediente_attachments_signed_sheet
  ON expediente_attachments (expediente_id, created_at DESC)
  WHERE file_name LIKE 'HojaFirmada-%';

CREATE INDEX IF NOT EXISTS idx_service_sheets_search_trgm
  ON service_sheets
  USING gin ((sheet_number || ' ' || service_name) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_haulages_search_trgm
  ON haulages
  USING gin ((truck_plate || ' ' || driver_name || ' ' || carrier_name) gin_trgm_ops);

CREATE TABLE IF NOT EXISTS ports (
  id          UUID PRIMARY KEY,
  code        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  city        TEXT NULL,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
--  5. Permisos (almacen_app)
-- ============================================================
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE warehouses TO almacen_app;
GRANT SELECT, INSERT ON TABLE audit_logs TO almacen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE idempotency_keys TO almacen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE exchange_rates TO almacen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE worker_heartbeats TO almacen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE users TO almacen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE user_sessions TO almacen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE expedientes TO almacen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE expediente_house_bls TO almacen_app;
GRANT USAGE, SELECT ON SEQUENCE expediente_correlative_seq TO almacen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE containers TO almacen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE receipt_discrepancies TO almacen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE haulages TO almacen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE service_sheets TO almacen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE sealing_acts TO almacen_app;
GRANT USAGE, SELECT ON SEQUENCE service_sheet_correlative_seq TO almacen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE preliquidations TO almacen_app;
GRANT USAGE, SELECT ON SEQUENCE preliquidation_correlative_seq TO almacen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE positioning_batches TO almacen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE positioning_items TO almacen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE expediente_attachments TO almacen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE yard_service_catalog TO almacen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE tariff_rates TO almacen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE ports TO almacen_app;

