-- ============================================================
--  0010-tariff-rates.sql
--  Tarifario vigente Bs/USD por almacén (RF-26)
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
