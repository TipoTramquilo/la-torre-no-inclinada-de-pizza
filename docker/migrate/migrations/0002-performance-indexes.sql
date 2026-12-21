-- ============================================================
--  ALMACEN AGD — Migración 0002: Índices de performance
--  - Índice parcial para adjuntos de hojas firmadas (ListServiceSheets LATERAL)
--  - Índices pg_trgm para búsqueda en service_sheets y haulages
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_expediente_attachments_signed_sheet
  ON expediente_attachments (expediente_id, created_at DESC)
  WHERE file_name LIKE 'HojaFirmada-%';

CREATE INDEX IF NOT EXISTS idx_service_sheets_search_trgm
  ON service_sheets
  USING gin ((sheet_number || ' ' || service_name) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_haulages_search_trgm
  ON haulages
  USING gin ((truck_plate || ' ' || driver_name || ' ' || carrier_name) gin_trgm_ops);
