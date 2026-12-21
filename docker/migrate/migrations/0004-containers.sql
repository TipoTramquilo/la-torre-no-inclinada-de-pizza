-- ============================================================
--  0004-containers.sql
--  Módulo de Contenedores (RF-08 a RF-15):
--  - Registro por expediente y sede (warehouse_id — RNF-07)
--  - Verificación de siglas y precinto + incidencias (RF-09)
--  - Relocalización SIDUNEA (RF-11)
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
