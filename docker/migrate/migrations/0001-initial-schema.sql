-- ============================================================
--  0001-initial-schema.sql
--  Esquema unificado (squashed) del Sistema Almacén Logístico (AGD)
--  Incluye módulos 0001..0010 + índices de keyset y pg_trgm.
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ------------------------------------------------------------
--  Sección: 0001-core-schema.sql
-- ------------------------------------------------------------
-- ============================================================
--  0001-core-schema.sql
--  Esquema inicial transversal del Sistema AlmacÃ©n LogÃ­stico (AGD)
--  Sin Redis: auditorÃ­a ISO 9001, idempotencia HTTP, tasa BCV y
--  latido del worker viven en PostgreSQL.
-- ============================================================

-- ------------------------------------------------------------
--  1. Almacenes / Sedes (Multi-almacÃ©n desde el dÃ­a 1 â€” RNF-07)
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
--  2. AuditorÃ­a inmutable ISO 9001 (RNF-05 / RF-04)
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
--  4. Tasa oficial BCV (RF-26 â€” persistencia en Postgres sin Redis)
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
--  Grants DML explÃ­citos para el grupo almacen_app
-- ------------------------------------------------------------
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE warehouses TO almacen_app;
GRANT SELECT, INSERT ON TABLE audit_logs TO almacen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE idempotency_keys TO almacen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE exchange_rates TO almacen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE worker_heartbeats TO almacen_app;

-- ------------------------------------------------------------
--  Sección: 0002-auth-users-sessions.sql
-- ------------------------------------------------------------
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

-- ------------------------------------------------------------
--  Sección: 0003-expedientes.sql
-- ------------------------------------------------------------
-- ============================================================
--  0003-expedientes.sql
--  MÃ³dulo de Expedientes (RF-01 a RF-07):
--  - Correlativo automÃ¡tico (EXP-YYYY-NNNN)
--  - Multi-almacÃ©n obligatorio (warehouse_id â€” RNF-07)
--  - Soporte MBL + mÃºltiples HBL / consignatarios (RF-05)
--  - NÃºmero de trÃ¡mite SENIAT (RF-03)
-- ============================================================

CREATE SEQUENCE IF NOT EXISTS expediente_correlative_seq START WITH 1 INCREMENT BY 1;

CREATE TABLE IF NOT EXISTS expedientes (
  id                     UUID PRIMARY KEY,
  warehouse_id           UUID NOT NULL REFERENCES warehouses (id),
  correlative            TEXT NOT NULL UNIQUE,
  master_bl              TEXT NOT NULL,
  vessel_name            TEXT NOT NULL,
  voyage_number          TEXT NOT NULL,
  shipping_line          TEXT NOT NULL,
  entry_modality         TEXT NOT NULL CHECK (entry_modality IN ('VESSEL_SIDE', 'AGD_TRANSFER')),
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

CREATE INDEX IF NOT EXISTS idx_expedientes_warehouse_status
  ON expedientes (warehouse_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_expedientes_customs_agent
  ON expedientes (customs_agent_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_expedientes_vessel_voyage
  ON expedientes (warehouse_id, vessel_name, voyage_number);

CREATE TABLE IF NOT EXISTS expediente_house_bls (
  id               UUID PRIMARY KEY,
  expediente_id    UUID NOT NULL REFERENCES expedientes (id) ON DELETE CASCADE,
  house_bl_number  TEXT NOT NULL,
  consignee_name   TEXT NOT NULL,
  description      TEXT NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (expediente_id, house_bl_number)
);

CREATE INDEX IF NOT EXISTS idx_expediente_house_bls_expediente
  ON expediente_house_bls (expediente_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE expedientes TO almacen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE expediente_house_bls TO almacen_app;
GRANT USAGE, SELECT ON SEQUENCE expediente_correlative_seq TO almacen_app;

-- ------------------------------------------------------------
--  Sección: 0004-containers.sql
-- ------------------------------------------------------------
-- ============================================================
--  0004-containers.sql
--  MÃ³dulo de Contenedores (RF-08 a RF-15):
--  - Registro por expediente y sede (warehouse_id â€” RNF-07)
--  - VerificaciÃ³n de siglas y precinto + incidencias (RF-09)
--  - RelocalizaciÃ³n SIDUNEA (RF-11)
--  - Permanencia 21d / Abandono Legal >35d (RF-12, RF-13)
--  - Planilla 84 y Pase de Salida (RF-14, RF-15)
-- ============================================================

CREATE TABLE IF NOT EXISTS containers (
  id                    UUID PRIMARY KEY,
  warehouse_id          UUID NOT NULL REFERENCES warehouses (id),
  expediente_id         UUID NOT NULL REFERENCES expedientes (id) ON DELETE RESTRICT,
  siglas                TEXT NOT NULL,
  size                  TEXT NOT NULL CHECK (size IN ('20FT', '40FT', '40HC', 'REEFER_40')),
  expected_seal_code    TEXT NOT NULL,
  physical_seal_code    TEXT NULL,
  yard_slot             TEXT NULL,
  status                TEXT NOT NULL DEFAULT 'AT_PORT' CHECK (
    status IN (
      'ON_VESSEL',
      'AT_PORT',
      'IN_HAULAGE',
      'IN_YARD',
      'IN_INSPECTION',
      'RELEASED',
      'WITHDRAWN',
      'LEGAL_ABANDONMENT'
    )
  ),
  customs_channel       TEXT NULL CHECK (customs_channel IN ('GREEN', 'YELLOW', 'RED')),
  received_at           TIMESTAMPTZ NULL,
  sidunea_relocated_at  TIMESTAMPTZ NULL,
  sidunea_reference     TEXT NULL,
  planilla84_number     TEXT NULL,
  exit_pass_number      TEXT NULL,
  withdrawn_at          TIMESTAMPTZ NULL,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (expediente_id, siglas)
);

CREATE INDEX IF NOT EXISTS idx_containers_warehouse_status
  ON containers (warehouse_id, status, received_at);

CREATE INDEX IF NOT EXISTS idx_containers_expediente
  ON containers (expediente_id);

CREATE INDEX IF NOT EXISTS idx_containers_siglas
  ON containers (siglas);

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

CREATE INDEX IF NOT EXISTS idx_receipt_discrepancies_container
  ON receipt_discrepancies (container_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE containers TO almacen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE receipt_discrepancies TO almacen_app;

-- ------------------------------------------------------------
--  Sección: 0005-haulages.sql
-- ------------------------------------------------------------
-- ============================================================
--  0005-haulages.sql
--  MÃ³dulo de Acarreos (RF-16 a RF-19):
--  - Traslados propios o terceros (gandola + chofer)
--  - 4 hitos: Salida, Carga, Regreso, Entrada a Patio
--  - Costo acordado USD para corte semanal a transportistas
-- ============================================================

CREATE TABLE IF NOT EXISTS haulages (
  id                  UUID PRIMARY KEY,
  warehouse_id        UUID NOT NULL REFERENCES warehouses (id),
  container_id        UUID NOT NULL REFERENCES containers (id) ON DELETE RESTRICT,
  carrier_type        TEXT NOT NULL CHECK (carrier_type IN ('OWN', 'THIRD_PARTY')),
  carrier_name        TEXT NOT NULL,
  truck_plate         TEXT NOT NULL,
  driver_name         TEXT NOT NULL,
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

CREATE INDEX IF NOT EXISTS idx_haulages_warehouse_status
  ON haulages (warehouse_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_haulages_container
  ON haulages (container_id);

CREATE INDEX IF NOT EXISTS idx_haulages_carrier_date
  ON haulages (warehouse_id, carrier_type, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE haulages TO almacen_app;

-- ------------------------------------------------------------
--  Sección: 0006-yard-services.sql
-- ------------------------------------------------------------
-- ============================================================
--  0006-yard-services.sql
--  MÃ³dulo de Servicios de Patio (RF-22 a RF-25):
--  - Hoja de Servicios ISO 9001 con 3 firmas fÃ­sicas (SENIAT,
--    Agente Aduanal, Encargado de Patio)
--  - Acta de Precintaje (cambio de precinto tras reconocimiento)
-- ============================================================

CREATE SEQUENCE IF NOT EXISTS service_sheet_correlative_seq START WITH 1 INCREMENT BY 1;

CREATE TABLE IF NOT EXISTS service_sheets (
  id                   UUID PRIMARY KEY,
  warehouse_id         UUID NOT NULL REFERENCES warehouses (id),
  container_id         UUID NOT NULL REFERENCES containers (id) ON DELETE RESTRICT,
  sheet_number         TEXT NOT NULL UNIQUE,
  service_name         TEXT NOT NULL,
  provider_type        TEXT NOT NULL CHECK (provider_type IN ('OWN', 'THIRD_PARTY')),
  provider_name        TEXT NOT NULL,
  quantity             INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price_usd       NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (unit_price_usd >= 0),
  status               TEXT NOT NULL DEFAULT 'OPEN' CHECK (
    status IN ('OPEN', 'PARTIALLY_SIGNED', 'SIGNED')
  ),
  signed_by_seniat_at  TIMESTAMPTZ NULL,
  signed_by_agent_at   TIMESTAMPTZ NULL,
  signed_by_yard_at    TIMESTAMPTZ NULL,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_service_sheets_warehouse_status
  ON service_sheets (warehouse_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_service_sheets_container
  ON service_sheets (container_id);

CREATE TABLE IF NOT EXISTS sealing_acts (
  id                  UUID PRIMARY KEY,
  warehouse_id        UUID NOT NULL REFERENCES warehouses (id),
  container_id        UUID NOT NULL REFERENCES containers (id) ON DELETE RESTRICT,
  previous_seal_code  TEXT NOT NULL,
  new_seal_code       TEXT NOT NULL,
  reason              TEXT NOT NULL,
  issued_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sealing_acts_container
  ON sealing_acts (container_id, issued_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE service_sheets TO almacen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE sealing_acts TO almacen_app;
GRANT USAGE, SELECT ON SEQUENCE service_sheet_correlative_seq TO almacen_app;

-- ------------------------------------------------------------
--  Sección: 0007-billing-projection.sql
-- ------------------------------------------------------------
-- ============================================================
--  0007-billing-projection.sql
--  MÃ³dulo de PreliquidaciÃ³n y ProyecciÃ³n Operativa Bs/USD (RF-26)
--  Nota: No es facturaciÃ³n fiscal ni contabilidad.
-- ============================================================

CREATE SEQUENCE IF NOT EXISTS preliquidation_correlative_seq START WITH 1 INCREMENT BY 1;

CREATE TABLE IF NOT EXISTS preliquidations (
  id                  UUID PRIMARY KEY,
  warehouse_id        UUID NOT NULL REFERENCES warehouses (id),
  container_id        UUID NOT NULL REFERENCES containers (id) ON DELETE RESTRICT,
  correlative         TEXT NOT NULL UNIQUE,
  storage_usd         NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (storage_usd >= 0),
  extra_storage_usd   NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (extra_storage_usd >= 0),
  services_usd        NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (services_usd >= 0),
  bolipuertos_usd     NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (bolipuertos_usd >= 0),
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
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_preliquidations_warehouse_status
  ON preliquidations (warehouse_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_preliquidations_container
  ON preliquidations (container_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE preliquidations TO almacen_app;
GRANT USAGE, SELECT ON SEQUENCE preliquidation_correlative_seq TO almacen_app;

-- ------------------------------------------------------------
--  Sección: 0008-customs-channel-positioning.sql
-- ------------------------------------------------------------
-- ============================================================
--  0008-customs-channel-positioning.sql
--  MÃ³dulo de SemÃ¡foro Aduanero y Posicionamiento SENIAT (RF-20, RF-21)
-- ============================================================

CREATE TABLE IF NOT EXISTS positioning_batches (
  id                UUID PRIMARY KEY,
  warehouse_id      UUID NOT NULL REFERENCES warehouses (id),
  scheduled_for     DATE NOT NULL,
  source_file_name  TEXT NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_positioning_batches_warehouse_date
  ON positioning_batches (warehouse_id, scheduled_for DESC);

CREATE TABLE IF NOT EXISTS positioning_items (
  id            UUID PRIMARY KEY,
  batch_id      UUID NOT NULL REFERENCES positioning_batches (id) ON DELETE CASCADE,
  siglas        TEXT NOT NULL,
  container_id  UUID NULL REFERENCES containers (id) ON DELETE SET NULL,
  yard_slot     TEXT NULL,
  match_status  TEXT NOT NULL CHECK (match_status IN ('MATCHED_IN_YARD', 'NOT_IN_YARD')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_positioning_items_batch
  ON positioning_items (batch_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE positioning_batches TO almacen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE positioning_items TO almacen_app;

-- ------------------------------------------------------------
--  Sección: 0009-documents.sql
-- ------------------------------------------------------------
-- ============================================================
--  0009-documents.sql
--  Metadatos de adjuntos digitales (carta + BL, listas SENIAT)
--  El binario vive en volumen persistente (`DOCUMENTS_STORAGE_PATH`)
-- ============================================================

CREATE TABLE IF NOT EXISTS expediente_attachments (
  id             UUID PRIMARY KEY,
  warehouse_id   UUID NOT NULL REFERENCES warehouses (id),
  expediente_id  UUID NOT NULL REFERENCES expedientes (id) ON DELETE CASCADE,
  document_kind  TEXT NOT NULL CHECK (document_kind IN ('LETTER', 'MASTER_BL', 'HOUSE_BL', 'SENIAT_LIST', 'OTHER')),
  file_name      TEXT NOT NULL,
  mime_type      TEXT NOT NULL,
  size_bytes     INTEGER NOT NULL CHECK (size_bytes > 0),
  storage_key    TEXT NOT NULL UNIQUE,
  uploaded_by    UUID NULL REFERENCES users (id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_expediente_attachments_expediente
  ON expediente_attachments (expediente_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE expediente_attachments TO almacen_app;

-- ------------------------------------------------------------
--  Sección: 0010-tariff-rates.sql
-- ------------------------------------------------------------
-- ============================================================
--  0010-tariff-rates.sql
--  Tarifario vigente Bs/USD por almacÃ©n (RF-26)
-- ============================================================

CREATE TABLE IF NOT EXISTS tariff_rates (
  id            UUID PRIMARY KEY,
  warehouse_id  UUID NOT NULL REFERENCES warehouses (id),
  code          TEXT NOT NULL,
  name          TEXT NOT NULL,
  price_usd     NUMERIC(12, 2) NOT NULL CHECK (price_usd >= 0),
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (warehouse_id, code)
);

CREATE INDEX IF NOT EXISTS idx_tariff_rates_warehouse
  ON tariff_rates (warehouse_id, is_active);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE tariff_rates TO almacen_app;

-- ------------------------------------------------------------
--  Índices de rendimiento (Keyset UUIDv7 + búsqueda pg_trgm)
-- ------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_expedientes_warehouse_id_desc
  ON expedientes (warehouse_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_expedientes_search_trgm
  ON expedientes USING gin (
    (correlative || ' ' || master_bl || ' ' || consignee_name || ' ' || vessel_name) gin_trgm_ops
  );
