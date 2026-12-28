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
        WHERE warehouse_id = $1 AND code = 'STORAGE_BASE' AND is_active = TRUE AND deleted_at IS NULL
        LIMIT 1
      ), 0) AS base_storage_usd,
      COALESCE((
        SELECT price_usd::float8
        FROM tariff_rates
        WHERE warehouse_id = $1 AND code = 'STORAGE_EXTRA_DAY' AND is_active = TRUE AND deleted_at IS NULL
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

export interface ContainersSqlFilter {
  warehouseId?: string;
  expedienteId?: string;
  customsAgentId?: string;
  status?: string;
  customsChannel?: string;
  search?: string;
  cursor?: string;
  sortOrder?: 'asc' | 'desc';
  limit?: number;
}

function buildContainersWhere(
  filter: ContainersSqlFilter,
  includeCursor: boolean,
): { whereClause: string; params: unknown[]; needsExpedienteJoin: boolean } {
  const conditions: string[] = [];
  const params: unknown[] = [];
  const needsExpedienteJoin = Boolean(filter.customsAgentId);

  if (filter.warehouseId) {
    params.push(filter.warehouseId);
    conditions.push(`c.warehouse_id = $${params.length}::uuid`);
  }
  if (filter.expedienteId) {
    params.push(filter.expedienteId);
    conditions.push(`c.expediente_id = $${params.length}::uuid`);
  }
  if (filter.customsAgentId) {
    params.push(filter.customsAgentId);
    conditions.push(`e.customs_agent_id = $${params.length}::uuid`);
  }
  if (filter.status) {
    params.push(filter.status);
    conditions.push(`c.status = $${params.length}`);
  }
  if (filter.customsChannel) {
    if (filter.customsChannel === 'NONE') {
      conditions.push('c.customs_channel IS NULL');
    } else {
      params.push(filter.customsChannel);
      conditions.push(`c.customs_channel = $${params.length}`);
    }
  }
  if (filter.search) {
    params.push(`%${filter.search}%`);
    conditions.push(`(c.siglas || ' ' || c.expected_seal_code) ILIKE $${params.length}`);
  }
  if (includeCursor && filter.cursor) {
    params.push(filter.cursor);
    const op = filter.sortOrder === 'asc' ? '>' : '<';
    conditions.push(`c.id ${op} $${params.length}::uuid`);
  }

  return {
    whereClause: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
    params,
    needsExpedienteJoin,
  };
}

export function buildFindAllContainersQuery(filter: ContainersSqlFilter & { limit: number }): {
  sql: string;
  params: unknown[];
} {
  const dir = filter.sortOrder === 'asc' ? 'ASC' : 'DESC';
  const { whereClause, params, needsExpedienteJoin } = buildContainersWhere(filter, true);
  params.push(filter.limit);
  const limitParam = `$${params.length}`;
  const joinClause = needsExpedienteJoin
    ? 'INNER JOIN expedientes e ON e.id = c.expediente_id'
    : '';

  const sql = `
    WITH page AS (
      SELECT c.*
      FROM containers c
      ${joinClause}
      ${whereClause}
      ORDER BY c.id ${dir}
      LIMIT ${limitParam}
    )
    SELECT ${CONTAINER_SELECT_ALIASED}
    FROM page c
    ORDER BY c.id ${dir}
  `;

  return { sql, params };
}

export function buildCountContainersSummaryQuery(filter: ContainersSqlFilter): {
  sql: string;
  params: unknown[];
} {
  const { whereClause, params, needsExpedienteJoin } = buildContainersWhere(filter, false);
  const joinClause = needsExpedienteJoin
    ? 'INNER JOIN expedientes e ON e.id = c.expediente_id'
    : '';
  const isUnfilteredWarehouse =
    !filter.expedienteId &&
    !filter.customsAgentId &&
    !filter.status &&
    !filter.customsChannel &&
    !filter.search;

  const discrepancyExpr = isUnfilteredWarehouse
    ? filter.warehouseId
      ? `(SELECT COUNT(DISTINCT d.container_id)::int FROM receipt_discrepancies d WHERE d.warehouse_id = $1::uuid)`
      : `(SELECT COUNT(DISTINCT d.container_id)::int FROM receipt_discrepancies d)`
    : `COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM receipt_discrepancies d WHERE d.container_id = c.id))::int`;

  const sql = `
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE c.status IN ('IN_YARD', 'IN_INSPECTION'))::int AS in_yard,
      COUNT(*) FILTER (
        WHERE c.received_at IS NOT NULL
          AND c.status IN ('IN_YARD', 'IN_INSPECTION')
          AND c.received_at <= NOW() - INTERVAL '21 days'
      )::int AS over_free_days,
      COUNT(*) FILTER (WHERE c.status = 'LEGAL_ABANDONMENT')::int AS legal_abandonment,
      ${discrepancyExpr} AS with_discrepancy
    FROM containers c
    ${joinClause}
    ${whereClause}
  `;

  return { sql, params };
}
