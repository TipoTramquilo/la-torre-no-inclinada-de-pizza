export const CUSTOMS_CHANNEL_SQL = {
  FIND_CONTAINER_STATE: `
    SELECT id, siglas, status, customs_channel, updated_at
    FROM containers
    WHERE id = $1
  `,
  ASSIGN_CHANNEL: `
    UPDATE containers
    SET customs_channel = $2,
        status = $3,
        updated_at = NOW()
    WHERE id = $1
    RETURNING id, siglas, status, customs_channel, updated_at
  `,
  INSERT_BATCH: `
    INSERT INTO positioning_batches (id, warehouse_id, scheduled_for, source_file_name)
    VALUES ($1, $2, $3::date, $4)
    RETURNING id, warehouse_id, TO_CHAR(scheduled_for, 'YYYY-MM-DD') AS scheduled_for, source_file_name, created_at
  `,
  FIND_IN_YARD_BY_SIGLAS: `
    SELECT id, siglas, yard_slot
    FROM containers
    WHERE warehouse_id = $1
      AND siglas = ANY($2::text[])
      AND status IN ('IN_YARD', 'IN_INSPECTION')
  `,
  INSERT_ITEM: `
    INSERT INTO positioning_items (id, batch_id, siglas, container_id, yard_slot, match_status)
    VALUES ($1, $2, $3, $4, $5, $6)
  `,
  LIST_BATCHES: `
    SELECT
      b.id,
      b.warehouse_id,
      TO_CHAR(b.scheduled_for, 'YYYY-MM-DD') AS scheduled_for,
      b.source_file_name,
      COUNT(i.id)::int AS total_requested,
      COUNT(i.id) FILTER (WHERE i.match_status = 'MATCHED_IN_YARD')::int AS matched_in_yard,
      COUNT(i.id) FILTER (WHERE i.match_status = 'NOT_IN_YARD')::int AS not_in_yard,
      b.created_at
    FROM positioning_batches b
    LEFT JOIN positioning_items i ON i.batch_id = b.id
    WHERE ($1::uuid IS NULL OR b.warehouse_id = $1)
    GROUP BY b.id
    ORDER BY b.scheduled_for DESC, b.created_at DESC
  `,
} as const;
