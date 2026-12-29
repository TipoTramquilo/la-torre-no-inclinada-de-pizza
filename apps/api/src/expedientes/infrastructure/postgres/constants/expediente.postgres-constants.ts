export const EXPEDIENTE_SQL = {
  INSERT: `
    INSERT INTO expedientes (
      id,
      warehouse_id,
      correlative,
      master_bl,
      vessel_name,
      voyage_number,
      shipping_line,
      entry_modality,
      cargo_type,
      customs_agent_id,
      consignee_name
    )
    VALUES (
      $1,
      $2,
      'EXP-' || TO_CHAR(NOW() AT TIME ZONE 'America/Caracas', 'YYYY') || '-' || (SELECT LPAD(v, GREATEST(4, LENGTH(v)), '0') FROM (SELECT nextval('expediente_correlative_seq')::text AS v) seq),
      $3,
      $4,
      $5,
      $6,
      $7,
      $8,
      $9,
      $10
    )
    RETURNING
      id,
      warehouse_id,
      correlative,
      master_bl,
      vessel_name,
      voyage_number,
      shipping_line,
      entry_modality,
      cargo_type,
      customs_agent_id,
      consignee_name,
      seniat_request_number,
      status,
      0::int AS house_bls_count,
      created_at,
      updated_at
  `,
  FIND_BY_ID: `
    SELECT
      e.id,
      e.warehouse_id,
      e.correlative,
      e.master_bl,
      e.vessel_name,
      e.voyage_number,
      e.shipping_line,
      e.entry_modality,
      e.cargo_type,
      e.customs_agent_id,
      e.consignee_name,
      e.seniat_request_number,
      e.status,
      COUNT(h.id)::int AS house_bls_count,
      e.created_at,
      e.updated_at
    FROM expedientes e
    LEFT JOIN expediente_house_bls h ON h.expediente_id = e.id
    WHERE e.id = $1
    GROUP BY e.id
  `,
  FIND_HOUSE_BLS: `
    SELECT id, expediente_id, house_bl_number, consignee_name, description, created_at
    FROM expediente_house_bls
    WHERE expediente_id = $1
    ORDER BY created_at ASC
  `,
  INSERT_HOUSE_BL: `
    INSERT INTO expediente_house_bls (id, expediente_id, house_bl_number, consignee_name, description)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING id, expediente_id, house_bl_number, consignee_name, description, created_at
  `,
  UPDATE_SENIAT_REQUEST: `
    UPDATE expedientes
    SET seniat_request_number = $2,
        status = 'SENIAT_SUBMITTED',
        updated_at = NOW()
    WHERE id = $1
    RETURNING
      id,
      warehouse_id,
      correlative,
      master_bl,
      vessel_name,
      voyage_number,
      shipping_line,
      entry_modality,
      cargo_type,
      customs_agent_id,
      consignee_name,
      seniat_request_number,
      status,
      (SELECT COUNT(*)::int FROM expediente_house_bls WHERE expediente_id = $1) AS house_bls_count,
      created_at,
      updated_at
  `,
  UPDATE_BATCH_SENIAT_REQUEST: `
    UPDATE expedientes
    SET seniat_request_number = $4,
        status = 'SENIAT_SUBMITTED',
        updated_at = NOW()
    WHERE ($1::uuid IS NULL OR warehouse_id = $1)
      AND UPPER(TRIM(vessel_name)) = UPPER(TRIM($2))
      AND UPPER(TRIM(voyage_number)) = UPPER(TRIM($3))
      AND status IN ('OPEN', 'CONSOLIDATED', 'SENIAT_SUBMITTED')
  `,
  UPDATE_MODALITY: `
    UPDATE expedientes
    SET entry_modality = $2,
        updated_at = NOW()
    WHERE id = $1
    RETURNING
      id,
      warehouse_id,
      correlative,
      master_bl,
      vessel_name,
      voyage_number,
      shipping_line,
      entry_modality,
      cargo_type,
      customs_agent_id,
      consignee_name,
      seniat_request_number,
      status,
      (SELECT COUNT(*)::int FROM expediente_house_bls WHERE expediente_id = $1) AS house_bls_count,
      created_at,
      updated_at
  `,
  FIND_CONSOLIDATED_GROUPS: `
    SELECT
      e.vessel_name,
      e.voyage_number,
      e.shipping_line,
      COUNT(DISTINCT e.id)::int AS expedientes_count,
      COUNT(c.id)::int AS containers_count
    FROM expedientes e
    LEFT JOIN containers c ON c.expediente_id = e.id
    WHERE ($1::uuid IS NULL OR e.warehouse_id = $1)
      AND e.status IN ('OPEN', 'CONSOLIDATED', 'SENIAT_SUBMITTED')
    GROUP BY e.vessel_name, e.voyage_number, e.shipping_line
    ORDER BY COUNT(c.id) DESC, e.vessel_name ASC, e.voyage_number ASC
    LIMIT 100
  `,
  FIND_CONSOLIDATED_CONTAINERS: `
    SELECT
      e.id AS expediente_id,
      e.correlative,
      e.master_bl,
      e.consignee_name,
      e.cargo_type,
      e.seniat_request_number,
      c.id AS container_id,
      c.siglas,
      c.expected_seal_code,
      c.status AS container_status
    FROM expedientes e
    LEFT JOIN containers c ON c.expediente_id = e.id
    WHERE ($1::uuid IS NULL OR e.warehouse_id = $1)
      AND e.vessel_name = $2
      AND e.voyage_number = $3
      AND e.status IN ('OPEN', 'CONSOLIDATED', 'SENIAT_SUBMITTED')
    ORDER BY e.correlative ASC, c.siglas ASC NULLS LAST
    LIMIT 500
  `,
} as const;

export interface ExpedientesSqlFilter {
  warehouseId?: string;
  customsAgentId?: string;
  status?: string;
  search?: string;
  cursor?: string;
  sortOrder?: 'asc' | 'desc';
  limit?: number;
}

function buildExpedientesWhere(
  filter: ExpedientesSqlFilter,
  includeCursor: boolean,
): {
  whereClause: string;
  params: unknown[];
} {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (filter.warehouseId) {
    params.push(filter.warehouseId);
    conditions.push(`e.warehouse_id = $${params.length}::uuid`);
  }
  if (filter.customsAgentId) {
    params.push(filter.customsAgentId);
    conditions.push(`e.customs_agent_id = $${params.length}::uuid`);
  }
  if (filter.status) {
    params.push(filter.status);
    conditions.push(`e.status = $${params.length}`);
  }
  if (filter.search) {
    params.push(`%${filter.search}%`);
    conditions.push(
      `(e.correlative || ' ' || e.master_bl || ' ' || e.consignee_name || ' ' || e.vessel_name) ILIKE $${params.length}`,
    );
  }
  if (includeCursor && filter.cursor) {
    params.push(filter.cursor);
    const op = filter.sortOrder === 'asc' ? '>' : '<';
    conditions.push(`e.id ${op} $${params.length}::uuid`);
  }

  return {
    whereClause: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
    params,
  };
}

export function buildFindAllExpedientesQuery(filter: ExpedientesSqlFilter & { limit: number }): {
  sql: string;
  params: unknown[];
} {
  const dir = filter.sortOrder === 'asc' ? 'ASC' : 'DESC';
  const { whereClause, params } = buildExpedientesWhere(filter, true);
  params.push(filter.limit);
  const limitParam = `$${params.length}`;

  const sql = `
    WITH page AS (
      SELECT
        e.id,
        e.warehouse_id,
        e.correlative,
        e.master_bl,
        e.vessel_name,
        e.voyage_number,
        e.shipping_line,
        e.entry_modality,
        e.cargo_type,
        e.customs_agent_id,
        e.consignee_name,
        e.seniat_request_number,
        e.status,
        e.created_at,
        e.updated_at
      FROM expedientes e
      ${whereClause}
      ORDER BY e.id ${dir}
      LIMIT ${limitParam}
    )
    SELECT
      p.id,
      p.warehouse_id,
      p.correlative,
      p.master_bl,
      p.vessel_name,
      p.voyage_number,
      p.shipping_line,
      p.entry_modality,
      p.cargo_type,
      p.customs_agent_id,
      p.consignee_name,
      p.seniat_request_number,
      p.status,
      COUNT(h.id)::int AS house_bls_count,
      p.created_at,
      p.updated_at
    FROM page p
    LEFT JOIN expediente_house_bls h ON h.expediente_id = p.id
    GROUP BY p.id, p.warehouse_id, p.correlative, p.master_bl, p.vessel_name, p.voyage_number,
             p.shipping_line, p.entry_modality, p.cargo_type, p.customs_agent_id, p.consignee_name,
             p.seniat_request_number, p.status, p.created_at, p.updated_at
    ORDER BY p.id ${dir}
  `;

  return { sql, params };
}

export function buildCountExpedientesSummaryQuery(filter: ExpedientesSqlFilter): {
  sql: string;
  params: unknown[];
} {
  const { whereClause, params } = buildExpedientesWhere(filter, false);
  const sql = `
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE e.status = 'OPEN')::int AS open,
      COUNT(*) FILTER (WHERE e.status = 'SENIAT_SUBMITTED')::int AS seniat_submitted,
      COUNT(*) FILTER (WHERE e.cargo_type = 'CONSOLIDATED')::int AS consolidated
    FROM expedientes e
    ${whereClause}
  `;
  return { sql, params };
}
