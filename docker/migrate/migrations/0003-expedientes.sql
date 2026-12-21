-- ============================================================
--  0003-expedientes.sql
--  Módulo de Expedientes (RF-01 a RF-07):
--  - Correlativo automático (EXP-YYYY-NNNN)
--  - Multi-almacén obligatorio (warehouse_id — RNF-07)
--  - Soporte MBL + múltiples HBL / consignatarios (RF-05)
--  - Número de trámite SENIAT (RF-03)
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
