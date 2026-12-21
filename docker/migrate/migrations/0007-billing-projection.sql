-- ============================================================
--  0007-billing-projection.sql
--  Módulo de Preliquidación y Proyección Operativa Bs/USD (RF-26)
--  Nota: No es facturación fiscal ni contabilidad.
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
