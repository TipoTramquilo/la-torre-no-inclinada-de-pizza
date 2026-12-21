-- ============================================================
--  0008-customs-channel-positioning.sql
--  Módulo de Semáforo Aduanero y Posicionamiento SENIAT (RF-20, RF-21)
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
