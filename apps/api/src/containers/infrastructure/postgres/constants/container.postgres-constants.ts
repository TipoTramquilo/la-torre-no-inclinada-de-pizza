const CONTAINER_COLUMNS = `
  id,
  warehouse_id,
  expediente_id,
  siglas,
  merchandise_type,
  expected_seal_code,
  physical_seal_code,
  status,
  customs_channel,
  received_at,
  bolipuertos_payment_ref,
  bolipuertos_paid_at,
  over_free_days_alerted_at,
  sidunea_relocated_at,
  sidunea_reference,
  sidunea_exit_pass_number,
  planilla84_number,
  exit_pass_number,
  withdrawn_at,
  cancelled_at,
  cancellation_reason,
  created_at,
  updated_at
`;

const CONTAINER_SELECT_ALIASED = `
  c.id,
  c.warehouse_id,
  c.expediente_id,
  c.siglas,
  c.merchandise_type,
  c.expected_seal_code,
  c.physical_seal_code,
  c.status,
  c.customs_channel,
  c.received_at,
  c.bolipuertos_payment_ref,
  c.bolipuertos_paid_at,
  c.over_free_days_alerted_at,
  c.sidunea_relocated_at,
  c.sidunea_reference,
  c.sidunea_exit_pass_number,
  c.planilla84_number,
  c.exit_pass_number,
  c.withdrawn_at,
  c.cancelled_at,
  c.cancellation_reason,
  EXISTS (
    SELECT 1 FROM receipt_discrepancies d WHERE d.container_id = c.id
  ) AS has_discrepancy,
  c.created_at,
  c.updated_at
`;

export const CONTAINER_SQL = {
  INSERT: `
    INSERT INTO containers (
      id,
      warehouse_id,
      expediente_id,
      siglas,
      merchandise_type,
      expected_seal_code
    )
    VALUES ($1, $2, $3, $4, $5, $6)
    RETURNING
      ${CONTAINER_COLUMNS},
      FALSE AS has_discrepancy
  `,
  FIND_BY_ID: `
    SELECT ${CONTAINER_SELECT_ALIASED}
    FROM containers c
    WHERE c.id = $1
  `,
  FIND_BY_ID_FOR_AGENT: `
    SELECT ${CONTAINER_SELECT_ALIASED}
    FROM containers c
    INNER JOIN expedientes e ON e.id = c.expediente_id
    WHERE c.id = $1
      AND ($2::uuid IS NULL OR e.customs_agent_id = $2)
  `,
  FIND_ALL_DESC: `
    SELECT ${CONTAINER_SELECT_ALIASED}
    FROM containers c
    INNER JOIN expedientes e ON e.id = c.expediente_id
    WHERE ($1::uuid IS NULL OR c.warehouse_id = $1)
      AND ($2::uuid IS NULL OR c.expediente_id = $2)
      AND ($3::uuid IS NULL OR e.customs_agent_id = $3)
      AND ($4::text IS NULL OR c.status = $4)
      AND (
        $5::text IS NULL
        OR ($5 = 'NONE' AND c.customs_channel IS NULL)
        OR ($5 <> 'NONE' AND c.customs_channel = $5)
      )
      AND (
        $6::text IS NULL
        OR (c.siglas || ' ' || c.expected_seal_code) ILIKE '%' || $6 || '%'
      )
      AND ($7::uuid IS NULL OR c.id < $7)
    ORDER BY c.id DESC
    LIMIT $8
  `,
  FIND_ALL_ASC: `
    SELECT ${CONTAINER_SELECT_ALIASED}
    FROM containers c
    INNER JOIN expedientes e ON e.id = c.expediente_id
    WHERE ($1::uuid IS NULL OR c.warehouse_id = $1)
      AND ($2::uuid IS NULL OR c.expediente_id = $2)
      AND ($3::uuid IS NULL OR e.customs_agent_id = $3)
      AND ($4::text IS NULL OR c.status = $4)
      AND (
        $5::text IS NULL
        OR ($5 = 'NONE' AND c.customs_channel IS NULL)
        OR ($5 <> 'NONE' AND c.customs_channel = $5)
      )
      AND (
        $6::text IS NULL
        OR (c.siglas || ' ' || c.expected_seal_code) ILIKE '%' || $6 || '%'
      )
      AND ($7::uuid IS NULL OR c.id > $7)
    ORDER BY c.id ASC
    LIMIT $8
  `,
  COUNT_SUMMARY_SIMPLE: `
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE c.status IN ('IN_YARD', 'IN_INSPECTION'))::int AS in_yard,
      COUNT(*) FILTER (
        WHERE c.received_at IS NOT NULL
          AND c.status IN ('IN_YARD', 'IN_INSPECTION')
          AND c.received_at <= NOW() - INTERVAL '21 days'
      )::int AS over_free_days,
      CASE
        WHEN $2::uuid IS NULL AND $3::text IS NULL AND $4::text IS NULL AND $5::text IS NULL THEN
          (
            SELECT COUNT(DISTINCT d.container_id)::int
            FROM receipt_discrepancies d
            WHERE ($1::uuid IS NULL OR d.warehouse_id = $1)
          )
        ELSE
          COUNT(*) FILTER (
            WHERE EXISTS (SELECT 1 FROM receipt_discrepancies d WHERE d.container_id = c.id)
          )::int
      END AS with_discrepancy
    FROM containers c
    WHERE ($1::uuid IS NULL OR c.warehouse_id = $1)
      AND ($2::uuid IS NULL OR c.expediente_id = $2)
      AND ($3::text IS NULL OR c.status = $3)
      AND (
        $4::text IS NULL
        OR ($4 = 'NONE' AND c.customs_channel IS NULL)
        OR ($4 <> 'NONE' AND c.customs_channel = $4)
      )
      AND (
        $5::text IS NULL
        OR (c.siglas || ' ' || c.expected_seal_code) ILIKE '%' || $5 || '%'
      )
  `,
  COUNT_SUMMARY: `
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE c.status IN ('IN_YARD', 'IN_INSPECTION'))::int AS in_yard,
      COUNT(*) FILTER (
        WHERE c.received_at IS NOT NULL
          AND c.status IN ('IN_YARD', 'IN_INSPECTION')
          AND c.received_at <= NOW() - INTERVAL '21 days'
      )::int AS over_free_days,
      COUNT(*) FILTER (
        WHERE EXISTS (SELECT 1 FROM receipt_discrepancies d WHERE d.container_id = c.id)
      )::int AS with_discrepancy
    FROM containers c
    INNER JOIN expedientes e ON e.id = c.expediente_id
    WHERE ($1::uuid IS NULL OR c.warehouse_id = $1)
      AND ($2::uuid IS NULL OR c.expediente_id = $2)
      AND ($3::uuid IS NULL OR e.customs_agent_id = $3)
      AND ($4::text IS NULL OR c.status = $4)
      AND (
        $5::text IS NULL
        OR ($5 = 'NONE' AND c.customs_channel IS NULL)
        OR ($5 <> 'NONE' AND c.customs_channel = $5)
      )
      AND (
        $6::text IS NULL
        OR (c.siglas || ' ' || c.expected_seal_code) ILIKE '%' || $6 || '%'
      )
  `,
  UPDATE_RECEIVE_IN_YARD: `
    UPDATE containers
    SET physical_seal_code = $2,
        status = 'IN_YARD',
        received_at = NOW(),
        updated_at = NOW()
    WHERE id = $1
    RETURNING
      ${CONTAINER_COLUMNS},
      $3::boolean AS has_discrepancy
  `,
  INSERT_DISCREPANCY: `
    INSERT INTO receipt_discrepancies (
      id,
      warehouse_id,
      container_id,
      expected_siglas,
      observed_siglas,
      expected_seal_code,
      observed_seal_code,
      notes
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
  `,
  UPDATE_BOLIPUERTOS_PAYMENT: `
    UPDATE containers
    SET bolipuertos_payment_ref = $2,
        bolipuertos_paid_at = NOW(),
        updated_at = NOW()
    WHERE id = $1
    RETURNING
      ${CONTAINER_COLUMNS},
      EXISTS (SELECT 1 FROM receipt_discrepancies d WHERE d.container_id = $1) AS has_discrepancy
  `,
  UPDATE_SIDUNEA_RELOCATION: `
    UPDATE containers
    SET sidunea_relocated_at = NOW(),
        sidunea_reference = $2,
        updated_at = NOW()
    WHERE id = $1
    RETURNING
      ${CONTAINER_COLUMNS},
      EXISTS (SELECT 1 FROM receipt_discrepancies d WHERE d.container_id = $1) AS has_discrepancy
  `,
  HAS_SETTLED_PRELIQUIDATION: `
    SELECT EXISTS (
      SELECT 1
      FROM preliquidations
      WHERE container_id = $1
        AND status = 'SETTLED'
    ) AS has_settled
  `,
  UPDATE_EXIT_PASS: `
    UPDATE containers
    SET planilla84_number = $2,
        sidunea_exit_pass_number = $3,
        exit_pass_number = $4,
        status = 'RELEASED',
        updated_at = NOW()
    WHERE id = $1
    RETURNING
      ${CONTAINER_COLUMNS},
      EXISTS (SELECT 1 FROM receipt_discrepancies d WHERE d.container_id = $1) AS has_discrepancy
  `,
  UPDATE_WITHDRAW: `
    UPDATE containers
    SET status = 'WITHDRAWN',
        withdrawn_at = NOW(),
        updated_at = NOW()
    WHERE id = $1
    RETURNING
      ${CONTAINER_COLUMNS},
      EXISTS (SELECT 1 FROM receipt_discrepancies d WHERE d.container_id = $1) AS has_discrepancy
  `,
  UPDATE_CANCEL: `
    UPDATE containers
    SET status = 'CANCELLED',
        cancelled_at = NOW(),
        cancellation_reason = $2,
        updated_at = NOW()
    WHERE id = $1
    RETURNING
      ${CONTAINER_COLUMNS},
      EXISTS (SELECT 1 FROM receipt_discrepancies d WHERE d.container_id = $1) AS has_discrepancy
  `,
  MARK_OVER_21_DAYS_ALERTED: `
    UPDATE containers
    SET over_free_days_alerted_at = NOW(),
        updated_at = NOW()
    WHERE status IN ('IN_YARD', 'IN_INSPECTION')
      AND received_at IS NOT NULL
      AND over_free_days_alerted_at IS NULL
      AND received_at <= NOW() - INTERVAL '21 days'
    RETURNING id
  `,
  MARK_OVER_35_DAYS_LEGAL_ABANDONMENT: `
    UPDATE containers
    SET status = 'LEGAL_ABANDONMENT',
        updated_at = NOW()
    WHERE status IN ('IN_YARD', 'IN_INSPECTION')
      AND received_at IS NOT NULL
      AND received_at <= NOW() - INTERVAL '35 days'
    RETURNING id
  `,
  REASSIGN_EXPEDIENTE: `
    UPDATE containers
    SET expediente_id = $2,
        updated_at = NOW()
    WHERE id = $1
    RETURNING
      ${CONTAINER_COLUMNS},
      EXISTS (SELECT 1 FROM receipt_discrepancies d WHERE d.container_id = $1) AS has_discrepancy
  `,
  GET_ACCRUED_CHARGES_CONTEXT: `
    SELECT
      COALESCE((
        SELECT price_usd::float8
        FROM tariff_rates
        WHERE warehouse_id = $1 AND code = 'STORAGE_BASE' AND is_active = TRUE
        LIMIT 1
      ), 0) AS base_storage_usd,
      COALESCE((
        SELECT price_usd::float8
        FROM tariff_rates
        WHERE warehouse_id = $1 AND code = 'STORAGE_EXTRA_DAY' AND is_active = TRUE
        LIMIT 1
      ), 0) AS extra_day_usd,
      COALESCE((
        SELECT SUM(quantity * unit_price_usd)::float8
        FROM service_sheets
        WHERE container_id = $2
      ), 0) AS services_usd
  `,
  GET_LATEST_PRELIQUIDATION: `
    SELECT
      id,
      correlative,
      status,
      storage_usd::float8 AS storage_usd,
      extra_storage_usd::float8 AS extra_storage_usd,
      services_usd::float8 AS services_usd,
      bolipuertos_usd::float8 AS bolipuertos_usd,
      discount_usd::float8 AS discount_usd,
      total_usd::float8 AS total_usd
    FROM preliquidations
    WHERE container_id = $1
      AND status <> 'CANCELLED'
    ORDER BY created_at DESC
    LIMIT 1
  `,
} as const;
