export const CONTAINER_SQL = {
  INSERT: `
    INSERT INTO containers (
      id,
      warehouse_id,
      expediente_id,
      siglas,
      expected_seal_code
    )
    VALUES ($1, $2, $3, $4, $5)
    RETURNING
      id,
      warehouse_id,
      expediente_id,
      siglas,
      expected_seal_code,
      physical_seal_code,
      yard_slot,
      status,
      customs_channel,
      received_at,
      sidunea_relocated_at,
      sidunea_reference,
      planilla84_number,
      exit_pass_number,
      withdrawn_at,
      FALSE AS has_discrepancy,
      created_at,
      updated_at
  `,
  FIND_BY_ID: `
    SELECT
      c.id,
      c.warehouse_id,
      c.expediente_id,
      c.siglas,
      c.expected_seal_code,
      c.physical_seal_code,
      c.yard_slot,
      c.status,
      c.customs_channel,
      c.received_at,
      c.sidunea_relocated_at,
      c.sidunea_reference,
      c.planilla84_number,
      c.exit_pass_number,
      c.withdrawn_at,
      EXISTS (
        SELECT 1 FROM receipt_discrepancies d WHERE d.container_id = c.id
      ) AS has_discrepancy,
      c.created_at,
      c.updated_at
    FROM containers c
    WHERE c.id = $1
  `,
  FIND_ALL_DESC: `
    SELECT
      c.id,
      c.warehouse_id,
      c.expediente_id,
      c.siglas,
      c.expected_seal_code,
      c.physical_seal_code,
      c.yard_slot,
      c.status,
      c.customs_channel,
      c.received_at,
      c.sidunea_relocated_at,
      c.sidunea_reference,
      c.planilla84_number,
      c.exit_pass_number,
      c.withdrawn_at,
      EXISTS (
        SELECT 1 FROM receipt_discrepancies d WHERE d.container_id = c.id
      ) AS has_discrepancy,
      c.created_at,
      c.updated_at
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
        OR (c.siglas || ' ' || c.expected_seal_code || ' ' || COALESCE(c.yard_slot, '')) ILIKE '%' || $6 || '%'
      )
      AND ($7::uuid IS NULL OR c.id < $7)
    ORDER BY c.id DESC
    LIMIT $8
  `,
  FIND_ALL_ASC: `
    SELECT
      c.id,
      c.warehouse_id,
      c.expediente_id,
      c.siglas,
      c.expected_seal_code,
      c.physical_seal_code,
      c.yard_slot,
      c.status,
      c.customs_channel,
      c.received_at,
      c.sidunea_relocated_at,
      c.sidunea_reference,
      c.planilla84_number,
      c.exit_pass_number,
      c.withdrawn_at,
      EXISTS (
        SELECT 1 FROM receipt_discrepancies d WHERE d.container_id = c.id
      ) AS has_discrepancy,
      c.created_at,
      c.updated_at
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
        OR (c.siglas || ' ' || c.expected_seal_code || ' ' || COALESCE(c.yard_slot, '')) ILIKE '%' || $6 || '%'
      )
      AND ($7::uuid IS NULL OR c.id > $7)
    ORDER BY c.id ASC
    LIMIT $8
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
        OR (c.siglas || ' ' || c.expected_seal_code || ' ' || COALESCE(c.yard_slot, '')) ILIKE '%' || $6 || '%'
      )
  `,
  UPDATE_RECEIVE_IN_YARD: `
    UPDATE containers
    SET physical_seal_code = $2,
        yard_slot = $3,
        status = 'IN_YARD',
        received_at = NOW(),
        updated_at = NOW()
    WHERE id = $1
    RETURNING
      id,
      warehouse_id,
      expediente_id,
      siglas,
      expected_seal_code,
      physical_seal_code,
      yard_slot,
      status,
      customs_channel,
      received_at,
      sidunea_relocated_at,
      sidunea_reference,
      planilla84_number,
      exit_pass_number,
      withdrawn_at,
      $4::boolean AS has_discrepancy,
      created_at,
      updated_at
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
  UPDATE_SIDUNEA_RELOCATION: `
    UPDATE containers
    SET sidunea_relocated_at = NOW(),
        sidunea_reference = $2,
        updated_at = NOW()
    WHERE id = $1
    RETURNING
      id,
      warehouse_id,
      expediente_id,
      siglas,
      expected_seal_code,
      physical_seal_code,
      yard_slot,
      status,
      customs_channel,
      received_at,
      sidunea_relocated_at,
      sidunea_reference,
      planilla84_number,
      exit_pass_number,
      withdrawn_at,
      EXISTS (SELECT 1 FROM receipt_discrepancies d WHERE d.container_id = $1) AS has_discrepancy,
      created_at,
      updated_at
  `,
  UPDATE_EXIT_PASS: `
    UPDATE containers
    SET planilla84_number = $2,
        exit_pass_number = $3,
        status = 'RELEASED',
        updated_at = NOW()
    WHERE id = $1
    RETURNING
      id,
      warehouse_id,
      expediente_id,
      siglas,
      expected_seal_code,
      physical_seal_code,
      yard_slot,
      status,
      customs_channel,
      received_at,
      sidunea_relocated_at,
      sidunea_reference,
      planilla84_number,
      exit_pass_number,
      withdrawn_at,
      EXISTS (SELECT 1 FROM receipt_discrepancies d WHERE d.container_id = $1) AS has_discrepancy,
      created_at,
      updated_at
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
      id,
      warehouse_id,
      expediente_id,
      siglas,
      expected_seal_code,
      physical_seal_code,
      yard_slot,
      status,
      customs_channel,
      received_at,
      sidunea_relocated_at,
      sidunea_reference,
      planilla84_number,
      exit_pass_number,
      withdrawn_at,
      EXISTS (SELECT 1 FROM receipt_discrepancies d WHERE d.container_id = $1) AS has_discrepancy,
      created_at,
      updated_at
  `,
} as const;
