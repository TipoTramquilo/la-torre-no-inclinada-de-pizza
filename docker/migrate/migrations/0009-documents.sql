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
