-- ============================================================
--  0006-yard-services.sql
--  Módulo de Servicios de Patio (RF-22 a RF-25):
--  - Hoja de Servicios ISO 9001 con 3 firmas físicas (SENIAT,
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
