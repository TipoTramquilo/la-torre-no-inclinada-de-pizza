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
    SELECT id, siglas
    FROM containers
    WHERE warehouse_id = $1
      AND siglas = ANY($2::text[])
      AND status IN ('IN_YARD', 'IN_INSPECTION')
  `,
  INSERT_ITEM: `
    INSERT INTO positioning_items (id, batch_id, siglas, container_id, match_status)
    VALUES ($1, $2, $3, $4, $5)
  `,
  LIST_BATCHES: `
    WITH page AS (
      SELECT
        id,
        warehouse_id,
        TO_CHAR(scheduled_for, 'YYYY-MM-DD') AS scheduled_for,
        source_file_name,
        created_at
      FROM positioning_batches
      WHERE ($1::uuid IS NULL OR warehouse_id = $1)
        AND ($2::date IS NULL OR scheduled_for = $2::date)
        AND ($3::uuid IS NULL OR id < $3)
      ORDER BY id DESC
      LIMIT $4
    )
    SELECT
      p.id,
      p.warehouse_id,
      p.scheduled_for,
      p.source_file_name,
      COUNT(i.id)::int AS total_requested,
      COUNT(i.id) FILTER (WHERE i.match_status = 'MATCHED_IN_YARD')::int AS matched_in_yard,
      COUNT(i.id) FILTER (WHERE i.match_status = 'NOT_IN_YARD')::int AS not_in_yard,
      p.created_at
    FROM page p
    LEFT JOIN positioning_items i ON i.batch_id = p.id
    GROUP BY p.id, p.warehouse_id, p.scheduled_for, p.source_file_name, p.created_at
    ORDER BY p.id DESC
  `,
  COUNT_SUMMARY: `
    SELECT
      (
        SELECT COUNT(*)::int
        FROM positioning_batches b
        WHERE ($1::uuid IS NULL OR b.warehouse_id = $1)
          AND ($2::date IS NULL OR b.scheduled_for = $2::date)
      ) AS total_batches,
      COUNT(i.id) FILTER (WHERE i.match_status = 'MATCHED_IN_YARD')::int AS total_matched,
      COUNT(i.id) FILTER (WHERE i.match_status = 'NOT_IN_YARD')::int AS total_not_in_yard
    FROM positioning_batches b
    LEFT JOIN positioning_items i ON i.batch_id = b.id
    WHERE ($1::uuid IS NULL OR b.warehouse_id = $1)
      AND ($2::date IS NULL OR b.scheduled_for = $2::date)
  `,
  FIND_BATCH_BY_ID: `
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
    WHERE b.id = $1
    GROUP BY b.id
  `,
  FIND_BATCH_ITEMS: `
    SELECT
      id,
      siglas,
      container_id,
      match_status
    FROM positioning_items
    WHERE batch_id = $1
    ORDER BY
      CASE WHEN match_status = 'MATCHED_IN_YARD' THEN 0 ELSE 1 END,
      siglas ASC
  `,
} as const;
