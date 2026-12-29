export const PRELIQUIDATION_SQL = {
  FIND_CONTAINER_STATUS: `
    SELECT status
    FROM containers
    WHERE id = $1
  `,
  INSERT: `
    INSERT INTO preliquidations (
      id,
      warehouse_id,
      container_id,
      correlative,
      storage_usd,
      extra_storage_usd,
      services_usd,
      discount_usd,
      total_usd,
      exchange_rate_bcv,
      exchange_rate_date,
      total_ves
    )
    VALUES (
      $1,
      $2,
      $3,
      'PRE-' || TO_CHAR(NOW() AT TIME ZONE 'America/Caracas', 'YYYY') || '-' || (SELECT LPAD(v, GREATEST(4, LENGTH(v)), '0') FROM (SELECT nextval('preliquidation_correlative_seq')::text AS v) seq),
      $4,
      $5,
      $6,
      $7,
      $8,
      $9,
      $10::date,
      $11
    )
    RETURNING
      id,
      warehouse_id,
      container_id,
      (SELECT siglas FROM containers WHERE id = $3) AS container_siglas,
      correlative,
      storage_usd::float8 AS storage_usd,
      extra_storage_usd::float8 AS extra_storage_usd,
      services_usd::float8 AS services_usd,
      discount_usd::float8 AS discount_usd,
      total_usd::float8 AS total_usd,
      exchange_rate_bcv::float8 AS exchange_rate_bcv,
      TO_CHAR(exchange_rate_date, 'YYYY-MM-DD') AS exchange_rate_date,
      total_ves::float8 AS total_ves,
      status,
      payment_reference,
      settled_at,
      cancelled_at,
      cancellation_reason,
      created_at,
      updated_at
  `,
  FIND_BY_ID: `
    SELECT
      p.id,
      p.warehouse_id,
      p.container_id,
      c.siglas AS container_siglas,
      p.correlative,
      p.storage_usd::float8 AS storage_usd,
      p.extra_storage_usd::float8 AS extra_storage_usd,
      p.services_usd::float8 AS services_usd,
      p.discount_usd::float8 AS discount_usd,
      p.total_usd::float8 AS total_usd,
      p.exchange_rate_bcv::float8 AS exchange_rate_bcv,
      TO_CHAR(p.exchange_rate_date, 'YYYY-MM-DD') AS exchange_rate_date,
      p.total_ves::float8 AS total_ves,
      p.status,
      p.payment_reference,
      p.settled_at,
      p.cancelled_at,
      p.cancellation_reason,
      p.created_at,
      p.updated_at
    FROM preliquidations p
    INNER JOIN containers c ON c.id = p.container_id
    WHERE p.id = $1
  `,
  MARK_SETTLED: `
    UPDATE preliquidations
    SET status = 'SETTLED',
        payment_reference = $2,
        settled_at = NOW(),
        updated_at = NOW()
    WHERE id = $1
    RETURNING
      id,
      warehouse_id,
      container_id,
      (SELECT siglas FROM containers WHERE id = preliquidations.container_id) AS container_siglas,
      correlative,
      storage_usd::float8 AS storage_usd,
      extra_storage_usd::float8 AS extra_storage_usd,
      services_usd::float8 AS services_usd,
      discount_usd::float8 AS discount_usd,
      total_usd::float8 AS total_usd,
      exchange_rate_bcv::float8 AS exchange_rate_bcv,
      TO_CHAR(exchange_rate_date, 'YYYY-MM-DD') AS exchange_rate_date,
      total_ves::float8 AS total_ves,
      status,
      payment_reference,
      settled_at,
      cancelled_at,
      cancellation_reason,
      created_at,
      updated_at
  `,
  MARK_CANCELLED: `
    UPDATE preliquidations
    SET status = 'CANCELLED',
        cancelled_at = NOW(),
        cancellation_reason = $2,
        updated_at = NOW()
    WHERE id = $1
    RETURNING
      id,
      warehouse_id,
      container_id,
      (SELECT siglas FROM containers WHERE id = preliquidations.container_id) AS container_siglas,
      correlative,
      storage_usd::float8 AS storage_usd,
      extra_storage_usd::float8 AS extra_storage_usd,
      services_usd::float8 AS services_usd,
      discount_usd::float8 AS discount_usd,
      total_usd::float8 AS total_usd,
      exchange_rate_bcv::float8 AS exchange_rate_bcv,
      TO_CHAR(exchange_rate_date, 'YYYY-MM-DD') AS exchange_rate_date,
      total_ves::float8 AS total_ves,
      status,
      payment_reference,
      settled_at,
      cancelled_at,
      cancellation_reason,
      created_at,
      updated_at
  `,
  INSERT_TARIFF: `
    INSERT INTO tariff_rates (id, warehouse_id, code, name, kind, price_usd)
    VALUES ($1, $2, $3, $4, $5, $6)
    RETURNING id, warehouse_id, code, name, kind, price_usd::float8 AS price_usd, is_active, created_at
  `,
  UPDATE_TARIFF: `
    UPDATE tariff_rates
    SET name = COALESCE($2, name),
        price_usd = COALESCE($3, price_usd),
        is_active = COALESCE($4, is_active),
        updated_at = NOW()
    WHERE id = $1
      AND deleted_at IS NULL
    RETURNING id, warehouse_id, code, name, kind, price_usd::float8 AS price_usd, is_active, created_at
  `,
  FIND_TARIFF_BY_ID: `
    SELECT id, warehouse_id, code, name, kind, price_usd::float8 AS price_usd, is_active, created_at
    FROM tariff_rates
    WHERE id = $1
      AND deleted_at IS NULL
  `,
  SOFT_DELETE_TARIFF: `
    UPDATE tariff_rates
    SET deleted_at = NOW(),
        is_active = FALSE,
        updated_at = NOW()
    WHERE id = $1
      AND deleted_at IS NULL
    RETURNING id
  `,
  LIST_TARIFFS: `
    SELECT id, warehouse_id, code, name, kind, price_usd::float8 AS price_usd, is_active, created_at
    FROM tariff_rates
    WHERE deleted_at IS NULL
      AND ($1::uuid IS NULL OR warehouse_id = $1)
      AND ($2::boolean = TRUE OR is_active = TRUE)
    ORDER BY code ASC
  `,
  PROJECTED_BALANCE: `
    WITH base_tariff AS (
      SELECT COALESCE((
        SELECT price_usd::float8
        FROM tariff_rates
        WHERE ($1::uuid IS NULL OR warehouse_id = $1)
          AND kind = 'STORAGE_BASE'
          AND is_active = TRUE
          AND deleted_at IS NULL
        ORDER BY updated_at DESC
        LIMIT 1
      ), 0) AS base_usd
    ),
    extra_tariff AS (
      SELECT COALESCE((
        SELECT price_usd::float8
        FROM tariff_rates
        WHERE ($1::uuid IS NULL OR warehouse_id = $1)
          AND kind = 'STORAGE_EXTRA_DAY'
          AND is_active = TRUE
        ORDER BY updated_at DESC
        LIMIT 1
      ), 0) AS extra_usd
    ),
    unbilled_containers AS (
      SELECT
        c.id,
        c.status,
        c.received_at
      FROM containers c
      WHERE ($1::uuid IS NULL OR c.warehouse_id = $1)
        AND c.status IN ('ON_VESSEL', 'AT_PORT', 'IN_HAULAGE', 'IN_YARD', 'IN_INSPECTION')
        AND NOT EXISTS (
          SELECT 1 FROM preliquidations p
          WHERE p.container_id = c.id AND p.status IN ('ISSUED', 'SETTLED')
        )
    )
    SELECT
      COALESCE((
        SELECT SUM(total_usd)::float8
        FROM preliquidations
        WHERE ($1::uuid IS NULL OR warehouse_id = $1)
          AND status IN ('ISSUED', 'SETTLED')
      ), 0) AS preliquidated_revenue_usd,
      COALESCE((
        SELECT SUM(
          (SELECT base_usd FROM base_tariff)
          + CASE
              WHEN uc.received_at IS NOT NULL
                THEN GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (NOW() - uc.received_at)) / 86400) - 21) * (SELECT extra_usd FROM extra_tariff)
              ELSE 0
            END
        )::float8
        FROM unbilled_containers uc
      ), 0) AS estimated_transit_yard_usd,
      (
        COALESCE((
          SELECT SUM(agreed_cost_usd)::float8
          FROM haulages
          WHERE ($1::uuid IS NULL OR warehouse_id = $1)
            AND carrier_type = 'THIRD_PARTY'
        ), 0)
        +
        COALESCE((
          SELECT SUM(i.quantity * i.unit_price_usd)::float8
          FROM service_sheet_items i
          INNER JOIN service_sheets s ON s.id = i.sheet_id
          WHERE ($1::uuid IS NULL OR s.warehouse_id = $1)
            AND i.provider_type = 'THIRD_PARTY'
        ), 0)
      ) AS projected_expense_usd,
      (
        SELECT COUNT(*)::int FROM containers
        WHERE ($1::uuid IS NULL OR warehouse_id = $1)
          AND status IN ('ON_VESSEL', 'AT_PORT', 'IN_HAULAGE')
      ) AS in_transit_containers,
      (
        SELECT COUNT(*)::int FROM containers
        WHERE ($1::uuid IS NULL OR warehouse_id = $1)
          AND status IN ('IN_YARD', 'IN_INSPECTION')
      ) AS in_yard_containers,
      (
        SELECT COUNT(DISTINCT container_id)::int FROM preliquidations
        WHERE ($1::uuid IS NULL OR warehouse_id = $1)
          AND status IN ('ISSUED', 'SETTLED')
      ) AS preliquidated_containers
  `,
  PROJECTED_BY_CONSIGNEE: `
    SELECT
      e.consignee_name AS label,
      COUNT(DISTINCT c.id)::int AS containers_count,
      COALESCE(SUM(p.total_usd), 0)::float8 AS projected_revenue_usd,
      COALESCE(SUM(h.third_party_haulage_usd), 0)::float8
        + COALESCE(SUM(s.third_party_services_usd), 0)::float8 AS projected_expense_usd
    FROM expedientes e
    INNER JOIN containers c ON c.expediente_id = e.id
    LEFT JOIN preliquidations p ON p.container_id = c.id AND p.status IN ('ISSUED', 'SETTLED')
    LEFT JOIN (
      SELECT container_id, SUM(agreed_cost_usd)::float8 AS third_party_haulage_usd
      FROM haulages WHERE carrier_type = 'THIRD_PARTY'
      GROUP BY container_id
    ) h ON h.container_id = c.id
    LEFT JOIN (
      SELECT s.container_id, SUM(i.quantity * i.unit_price_usd)::float8 AS third_party_services_usd
      FROM service_sheet_items i
      INNER JOIN service_sheets s ON s.id = i.sheet_id
      WHERE i.provider_type = 'THIRD_PARTY'
      GROUP BY s.container_id
    ) s ON s.container_id = c.id
    WHERE ($1::uuid IS NULL OR e.warehouse_id = $1)
      AND c.status <> 'CANCELLED'
    GROUP BY e.consignee_name
    ORDER BY projected_revenue_usd DESC, containers_count DESC
    LIMIT 25
  `,
  PROJECTED_BY_AGENT: `
    SELECT
      COALESCE(u.full_name, 'Sin Agente Asignado') AS label,
      COUNT(DISTINCT c.id)::int AS containers_count,
      COALESCE(SUM(p.total_usd), 0)::float8 AS projected_revenue_usd,
      COALESCE(SUM(h.third_party_haulage_usd), 0)::float8
        + COALESCE(SUM(s.third_party_services_usd), 0)::float8 AS projected_expense_usd
    FROM expedientes e
    INNER JOIN containers c ON c.expediente_id = e.id
    LEFT JOIN users u ON u.id = e.customs_agent_id
    LEFT JOIN preliquidations p ON p.container_id = c.id AND p.status IN ('ISSUED', 'SETTLED')
    LEFT JOIN (
      SELECT container_id, SUM(agreed_cost_usd)::float8 AS third_party_haulage_usd
      FROM haulages WHERE carrier_type = 'THIRD_PARTY'
      GROUP BY container_id
    ) h ON h.container_id = c.id
    LEFT JOIN (
      SELECT s.container_id, SUM(i.quantity * i.unit_price_usd)::float8 AS third_party_services_usd
      FROM service_sheet_items i
      INNER JOIN service_sheets s ON s.id = i.sheet_id
      WHERE i.provider_type = 'THIRD_PARTY'
      GROUP BY s.container_id
    ) s ON s.container_id = c.id
    WHERE ($1::uuid IS NULL OR e.warehouse_id = $1)
      AND c.status <> 'CANCELLED'
    GROUP BY COALESCE(u.full_name, 'Sin Agente Asignado')
    ORDER BY projected_revenue_usd DESC, containers_count DESC
    LIMIT 25
  `,
  PROJECTED_BY_SERVICE: `
    SELECT
      i.service_name AS label,
      COUNT(DISTINCT s.container_id)::int AS containers_count,
      COALESCE(SUM(i.quantity * i.unit_price_usd), 0)::float8 AS projected_revenue_usd,
      COALESCE(SUM(i.quantity * i.unit_price_usd) FILTER (WHERE i.provider_type = 'THIRD_PARTY'), 0)::float8 AS projected_expense_usd
    FROM service_sheet_items i
    INNER JOIN service_sheets s ON s.id = i.sheet_id
    WHERE ($1::uuid IS NULL OR s.warehouse_id = $1)
    GROUP BY i.service_name
    ORDER BY projected_revenue_usd DESC, containers_count DESC
    LIMIT 25
  `,
} as const;

export interface PreliquidationsSqlFilter {
  warehouseId?: string;
  customsAgentId?: string;
  status?: string;
  search?: string;
  cursor?: string;
  sortOrder?: 'asc' | 'desc';
  limit?: number;
}

function buildPreliquidationsWhere(
  filter: PreliquidationsSqlFilter,
  includeCursor: boolean,
): {
  whereClause: string;
  params: unknown[];
  needsContainerJoin: boolean;
  needsExpedienteJoin: boolean;
} {
  const conditions: string[] = [];
  const params: unknown[] = [];
  const needsExpedienteJoin = Boolean(filter.customsAgentId);
  const needsContainerJoin = needsExpedienteJoin || Boolean(filter.search);

  if (filter.warehouseId) {
    params.push(filter.warehouseId);
    conditions.push(`p.warehouse_id = $${params.length}::uuid`);
  }
  if (filter.customsAgentId) {
    params.push(filter.customsAgentId);
    conditions.push(`e.customs_agent_id = $${params.length}::uuid`);
  }
  if (filter.status) {
    params.push(filter.status);
    conditions.push(`p.status = $${params.length}`);
  }
  if (filter.search) {
    params.push(`%${filter.search}%`);
    const p = `$${params.length}`;
    conditions.push(
      `((p.correlative || ' ' || COALESCE(p.payment_reference, '')) ILIKE ${p} OR c.siglas ILIKE ${p})`,
    );
  }
  if (includeCursor && filter.cursor) {
    params.push(filter.cursor);
    const op = filter.sortOrder === 'asc' ? '>' : '<';
    conditions.push(`p.id ${op} $${params.length}::uuid`);
  }

  return {
    whereClause: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
    params,
    needsContainerJoin,
    needsExpedienteJoin,
  };
}

export function buildFindAllPreliquidationsQuery(
  filter: PreliquidationsSqlFilter & { limit: number },
): { sql: string; params: unknown[] } {
  const dir = filter.sortOrder === 'asc' ? 'ASC' : 'DESC';
  const { whereClause, params, needsContainerJoin, needsExpedienteJoin } =
    buildPreliquidationsWhere(filter, true);
  params.push(filter.limit);
  const limitParam = `$${params.length}`;

  const pageJoins = [
    needsContainerJoin ? 'INNER JOIN containers c ON c.id = p.container_id' : '',
    needsExpedienteJoin ? 'INNER JOIN expedientes e ON e.id = c.expediente_id' : '',
  ]
    .filter(Boolean)
    .join('\n      ');

  const sql = `
    WITH page AS (
      SELECT
        p.id,
        p.warehouse_id,
        p.container_id,
        p.correlative,
        p.storage_usd,
        p.extra_storage_usd,
        p.services_usd,
        p.discount_usd,
        p.total_usd,
        p.exchange_rate_bcv,
        p.exchange_rate_date,
        p.total_ves,
        p.status,
        p.payment_reference,
        p.settled_at,
        p.cancelled_at,
        p.cancellation_reason,
        p.created_at,
        p.updated_at
      FROM preliquidations p
      ${pageJoins}
      ${whereClause}
      ORDER BY p.id ${dir}
      LIMIT ${limitParam}
    )
    SELECT
      p.id,
      p.warehouse_id,
      p.container_id,
      c.siglas AS container_siglas,
      p.correlative,
      p.storage_usd::float8 AS storage_usd,
      p.extra_storage_usd::float8 AS extra_storage_usd,
      p.services_usd::float8 AS services_usd,
      p.discount_usd::float8 AS discount_usd,
      p.total_usd::float8 AS total_usd,
      p.exchange_rate_bcv::float8 AS exchange_rate_bcv,
      TO_CHAR(p.exchange_rate_date, 'YYYY-MM-DD') AS exchange_rate_date,
      p.total_ves::float8 AS total_ves,
      p.status,
      p.payment_reference,
      p.settled_at,
      p.cancelled_at,
      p.cancellation_reason,
      p.created_at,
      p.updated_at
    FROM page p
    INNER JOIN containers c ON c.id = p.container_id
    ORDER BY p.id ${dir}
  `;

  return { sql, params };
}

export function buildCountPreliquidationsSummaryQuery(filter: PreliquidationsSqlFilter): {
  sql: string;
  params: unknown[];
} {
  const { whereClause, params, needsContainerJoin, needsExpedienteJoin } =
    buildPreliquidationsWhere(filter, false);
  const joins = [
    needsContainerJoin ? 'INNER JOIN containers c ON c.id = p.container_id' : '',
    needsExpedienteJoin ? 'INNER JOIN expedientes e ON e.id = c.expediente_id' : '',
  ]
    .filter(Boolean)
    .join('\n    ');

  const sql = `
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE p.status = 'ISSUED')::int AS issued,
      COUNT(*) FILTER (WHERE p.status = 'SETTLED')::int AS settled,
      COALESCE(SUM(p.total_usd) FILTER (WHERE p.status IN ('ISSUED', 'SETTLED')), 0)::float8 AS total_usd
    FROM preliquidations p
    ${joins}
    ${whereClause}
  `;
  return { sql, params };
}
