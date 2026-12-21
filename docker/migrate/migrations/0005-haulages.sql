-- ============================================================
--  0005-haulages.sql
--  Módulo de Acarreos (RF-16 a RF-19):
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
