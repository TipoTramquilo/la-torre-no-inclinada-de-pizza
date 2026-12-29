export const YARD_SERVICES_SQL = {
  FIND_CONTAINER_STATUS: `
    SELECT status
    FROM containers
    WHERE id = $1
  `,
  FIND_OPEN_SHEET_FOR_CONTAINER: `
    SELECT id
    FROM service_sheets
    WHERE container_id = $1
      AND status <> 'SIGNED'
    ORDER BY created_at DESC
    LIMIT 1
  `,
  INSERT_SHEET_HEADER: `
    INSERT INTO service_sheets (
      id,
      warehouse_id,
      container_id,
      sheet_number
    )
    VALUES (
      $1,
      $2,
      $3,
      'HS-' || TO_CHAR(NOW() AT TIME ZONE 'America/Caracas', 'YYYY') || '-' || (SELECT LPAD(v, GREATEST(4, LENGTH(v)), '0') FROM (SELECT nextval('service_sheet_correlative_seq')::text AS v) seq)
    )
    RETURNING id
  `,
  TOUCH_SHEET: `
    UPDATE service_sheets
    SET updated_at = NOW()
    WHERE id = $1
  `,
  FIND_SHEET_ITEM_BY_CATALOG: `
    SELECT id
    FROM service_sheet_items
    WHERE sheet_id = $1
      AND catalog_service_id = $2
    LIMIT 1
  `,
  DELETE_UNSELECTED_SHEET_ITEMS: `
    DELETE FROM service_sheet_items
    WHERE sheet_id = $1
      AND (catalog_service_id IS NULL OR NOT (catalog_service_id = ANY($2::uuid[])))
  `,
  DELETE_OPEN_SHEET_BY_ID: `
    DELETE FROM service_sheets
    WHERE id = $1
      AND status <> 'SIGNED'
  `,
  INSERT_SHEET_ITEM: `
    INSERT INTO service_sheet_items (
      id,
      sheet_id,
      catalog_service_id,
      service_name,
      provider_type,
      provider_name,
      quantity,
      unit_price_usd
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
  `,
  FIND_SHEET_BY_ID: `
    SELECT
      s.id,
      s.warehouse_id,
      s.container_id,
      c.siglas AS container_siglas,
      s.sheet_number,
      COALESCE(items_agg.items, '[]'::json) AS items,
      COALESCE(items_agg.total_usd, 0)::float8 AS total_usd,
      s.status,
      s.signed_by_seniat_at,
      s.signed_by_agent_at,
      s.signed_by_yard_at,
      signed_att.id AS signed_attachment_id,
      s.created_at,
      s.updated_at
    FROM service_sheets s
    INNER JOIN containers c ON c.id = s.container_id
    LEFT JOIN LATERAL (
      SELECT
        json_agg(
          json_build_object(
            'id', i.id,
            'sheet_id', i.sheet_id,
            'catalog_service_id', i.catalog_service_id,
            'service_name', i.service_name,
            'provider_type', i.provider_type,
            'provider_name', i.provider_name,
            'quantity', i.quantity,
            'unit_price_usd', i.unit_price_usd::float8,
            'created_at', i.created_at
          )
          ORDER BY i.created_at ASC
        ) AS items,
        SUM(i.quantity * i.unit_price_usd)::float8 AS total_usd
      FROM service_sheet_items i
      WHERE i.sheet_id = s.id
    ) items_agg ON TRUE
    LEFT JOIN LATERAL (
      SELECT a.id
      FROM expediente_attachments a
      WHERE a.expediente_id = c.expediente_id
        AND a.file_name LIKE ('HojaFirmada-' || s.sheet_number || '-%')
      ORDER BY a.created_at DESC
      LIMIT 1
    ) signed_att ON TRUE
    WHERE s.id = $1
  `,
  SIGN_SHEET: `
    UPDATE service_sheets
    SET
      signed_by_seniat_at = CASE WHEN $2 = 'SENIAT' THEN COALESCE(signed_by_seniat_at, NOW()) ELSE signed_by_seniat_at END,
      signed_by_agent_at  = CASE WHEN $2 = 'CUSTOMS_AGENT' THEN COALESCE(signed_by_agent_at, NOW()) ELSE signed_by_agent_at END,
      signed_by_yard_at   = CASE WHEN $2 = 'YARD_SUPERVISOR' THEN COALESCE(signed_by_yard_at, NOW()) ELSE signed_by_yard_at END,
      status = CASE
        WHEN (CASE WHEN $2 = 'SENIAT' THEN NOW() ELSE signed_by_seniat_at END) IS NOT NULL
         AND (CASE WHEN $2 = 'CUSTOMS_AGENT' THEN NOW() ELSE signed_by_agent_at END) IS NOT NULL
         AND (CASE WHEN $2 = 'YARD_SUPERVISOR' THEN NOW() ELSE signed_by_yard_at END) IS NOT NULL
        THEN 'SIGNED'
        ELSE 'PARTIALLY_SIGNED'
      END,
      updated_at = NOW()
    WHERE id = $1
    RETURNING id
  `,
  INSERT_SEALING_ACT: `
    INSERT INTO sealing_acts (
      id,
      warehouse_id,
      container_id,
      previous_seal_code,
      new_seal_code,
      reason
    )
    VALUES ($1, $2, $3, $4, $5, $6)
    RETURNING id, warehouse_id, container_id, previous_seal_code, new_seal_code, reason, issued_at
  `,
  UPDATE_CONTAINER_SEAL: `
    UPDATE containers
    SET physical_seal_code = $2,
        updated_at = NOW()
    WHERE id = $1
  `,
  LIST_SEALING_ACTS: `
    SELECT
      sa.id,
      sa.warehouse_id,
      sa.container_id,
      c.siglas AS container_siglas,
      sa.previous_seal_code,
      sa.new_seal_code,
      sa.reason,
      sa.issued_at
    FROM sealing_acts sa
    INNER JOIN containers c ON c.id = sa.container_id
    WHERE ($1::uuid IS NULL OR sa.warehouse_id = $1)
    ORDER BY sa.issued_at DESC
    LIMIT 100
  `,
  INSERT_CATALOG_ITEM: `
    INSERT INTO yard_service_catalog (
      id,
      warehouse_id,
      code,
      name,
      provider_type,
      default_provider_name,
      price_usd
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7)
    RETURNING
      id,
      warehouse_id,
      code,
      name,
      provider_type,
      default_provider_name,
      price_usd::float8 AS price_usd,
      is_active,
      created_at,
      updated_at
  `,
  UPDATE_CATALOG_ITEM: `
    UPDATE yard_service_catalog
    SET code = COALESCE($2, code),
        name = COALESCE($3, name),
        provider_type = COALESCE($4, provider_type),
        default_provider_name = COALESCE($5, default_provider_name),
        price_usd = COALESCE($6, price_usd),
        is_active = COALESCE($7, is_active),
        updated_at = NOW()
    WHERE id = $1
      AND deleted_at IS NULL
    RETURNING
      id,
      warehouse_id,
      code,
      name,
      provider_type,
      default_provider_name,
      price_usd::float8 AS price_usd,
      is_active,
      created_at,
      updated_at
  `,
  SOFT_DELETE_CATALOG_ITEM: `
    UPDATE yard_service_catalog
    SET deleted_at = NOW(),
        is_active = FALSE,
        updated_at = NOW()
    WHERE id = $1
      AND deleted_at IS NULL
    RETURNING id
  `,
  FIND_CATALOG_ITEM_BY_ID: `
    SELECT
      id,
      warehouse_id,
      code,
      name,
      provider_type,
      default_provider_name,
      price_usd::float8 AS price_usd,
      is_active,
      created_at,
      updated_at
    FROM yard_service_catalog
    WHERE id = $1
      AND deleted_at IS NULL
  `,
  LIST_CATALOG_ITEMS: `
    SELECT
      id,
      warehouse_id,
      code,
      name,
      provider_type,
      default_provider_name,
      price_usd::float8 AS price_usd,
      is_active,
      created_at,
      updated_at
    FROM yard_service_catalog
    WHERE deleted_at IS NULL
      AND ($1::uuid IS NULL OR warehouse_id = $1)
      AND ($2::boolean = TRUE OR is_active = TRUE)
    ORDER BY provider_type ASC, name ASC
  `,
} as const;

export interface ServiceSheetsSqlFilter {
  warehouseId?: string;
  status?: string;
  search?: string;
  cursor?: string;
  sortOrder?: 'asc' | 'desc';
  limit?: number;
}

function buildServiceSheetsWhere(
  filter: ServiceSheetsSqlFilter,
  includeCursor: boolean,
): { whereClause: string; params: unknown[]; needsContainerJoin: boolean } {
  const conditions: string[] = [];
  const params: unknown[] = [];
  const needsContainerJoin = Boolean(filter.search);

  if (filter.warehouseId) {
    params.push(filter.warehouseId);
    conditions.push(`s.warehouse_id = $${params.length}::uuid`);
  }
  if (filter.status) {
    params.push(filter.status);
    conditions.push(`s.status = $${params.length}`);
  }
  if (filter.search) {
    params.push(`%${filter.search}%`);
    const p = `$${params.length}`;
    conditions.push(
      `(s.sheet_number ILIKE ${p} OR c.siglas ILIKE ${p} OR EXISTS (SELECT 1 FROM service_sheet_items i WHERE i.sheet_id = s.id AND i.service_name ILIKE ${p}))`,
    );
  }
  if (includeCursor && filter.cursor) {
    params.push(filter.cursor);
    const op = filter.sortOrder === 'asc' ? '>' : '<';
    conditions.push(`s.id ${op} $${params.length}::uuid`);
  }

  return {
    whereClause: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
    params,
    needsContainerJoin,
  };
}

export function buildFindAllServiceSheetsQuery(
  filter: ServiceSheetsSqlFilter & { limit: number },
): { sql: string; params: unknown[] } {
  const dir = filter.sortOrder === 'asc' ? 'ASC' : 'DESC';
  const { whereClause, params, needsContainerJoin } = buildServiceSheetsWhere(filter, true);
  params.push(filter.limit);
  const limitParam = `$${params.length}`;
  const pageJoin = needsContainerJoin ? 'INNER JOIN containers c ON c.id = s.container_id' : '';

  const sql = `
    WITH page AS (
      SELECT
        s.id,
        s.warehouse_id,
        s.container_id,
        s.sheet_number,
        s.status,
        s.signed_by_seniat_at,
        s.signed_by_agent_at,
        s.signed_by_yard_at,
        s.created_at,
        s.updated_at
      FROM service_sheets s
      ${pageJoin}
      ${whereClause}
      ORDER BY s.id ${dir}
      LIMIT ${limitParam}
    )
    SELECT
      p.id,
      p.warehouse_id,
      p.container_id,
      c.siglas AS container_siglas,
      p.sheet_number,
      COALESCE(items_agg.items, '[]'::json) AS items,
      COALESCE(items_agg.total_usd, 0)::float8 AS total_usd,
      p.status,
      p.signed_by_seniat_at,
      p.signed_by_agent_at,
      p.signed_by_yard_at,
      signed_att.id AS signed_attachment_id,
      p.created_at,
      p.updated_at
    FROM page p
    INNER JOIN containers c ON c.id = p.container_id
    LEFT JOIN LATERAL (
      SELECT
        json_agg(
          json_build_object(
            'id', i.id,
            'sheet_id', i.sheet_id,
            'catalog_service_id', i.catalog_service_id,
            'service_name', i.service_name,
            'provider_type', i.provider_type,
            'provider_name', i.provider_name,
            'quantity', i.quantity,
            'unit_price_usd', i.unit_price_usd::float8,
            'created_at', i.created_at
          )
          ORDER BY i.created_at ASC
        ) AS items,
        SUM(i.quantity * i.unit_price_usd)::float8 AS total_usd
      FROM service_sheet_items i
      WHERE i.sheet_id = p.id
    ) items_agg ON TRUE
    LEFT JOIN LATERAL (
      SELECT a.id
      FROM expediente_attachments a
      WHERE a.expediente_id = c.expediente_id
        AND a.file_name LIKE ('HojaFirmada-' || p.sheet_number || '-%')
      ORDER BY a.created_at DESC
      LIMIT 1
    ) signed_att ON TRUE
    ORDER BY p.id ${dir}
  `;

  return { sql, params };
}

export function buildCountServiceSheetsSummaryQuery(filter: ServiceSheetsSqlFilter): {
  sql: string;
  params: unknown[];
} {
  const { whereClause, params, needsContainerJoin } = buildServiceSheetsWhere(filter, false);
  const joinClause = needsContainerJoin ? 'INNER JOIN containers c ON c.id = s.container_id' : '';
  const sql = `
    SELECT
      COUNT(DISTINCT s.id)::int AS total,
      COUNT(DISTINCT s.id) FILTER (WHERE s.status <> 'SIGNED')::int AS pending,
      COUNT(DISTINCT s.id) FILTER (WHERE s.status = 'SIGNED')::int AS signed,
      COALESCE(SUM(i.quantity * i.unit_price_usd), 0)::float8 AS total_usd
    FROM service_sheets s
    LEFT JOIN service_sheet_items i ON i.sheet_id = s.id
    ${joinClause}
    ${whereClause}
  `;
  return { sql, params };
}
