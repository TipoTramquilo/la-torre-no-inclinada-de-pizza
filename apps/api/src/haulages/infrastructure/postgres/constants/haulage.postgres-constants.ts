export const HAULAGE_SQL = {
  INSERT: `
    INSERT INTO haulages (
      id,
      warehouse_id,
      container_id,
      carrier_type,
      carrier_name,
      truck_plate,
      driver_name,
      origin,
      scheduled_at,
      agreed_cost_usd
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    RETURNING
      id,
      warehouse_id,
      container_id,
      (SELECT siglas FROM containers WHERE id = $3) AS container_siglas,
      carrier_type,
      carrier_name,
      truck_plate,
      driver_name,
      origin,
      scheduled_at,
      agreed_cost_usd::float8 AS agreed_cost_usd,
      status,
      departed_at,
      loaded_at,
      returning_at,
      arrived_at_yard_at,
      created_at,
      updated_at
  `,
  FIND_BY_ID: `
    SELECT
      h.id,
      h.warehouse_id,
      h.container_id,
      c.siglas AS container_siglas,
      h.carrier_type,
      h.carrier_name,
      h.truck_plate,
      h.driver_name,
      h.origin,
      h.scheduled_at,
      h.agreed_cost_usd::float8 AS agreed_cost_usd,
      h.status,
      h.departed_at,
      h.loaded_at,
      h.returning_at,
      h.arrived_at_yard_at,
      h.created_at,
      h.updated_at
    FROM haulages h
    INNER JOIN containers c ON c.id = h.container_id
    WHERE h.id = $1
  `,
  ADVANCE_MILESTONE: `
    UPDATE haulages
    SET status = $2,
        departed_at = CASE WHEN $2 = 'DEPARTED' THEN NOW() ELSE departed_at END,
        loaded_at = CASE WHEN $2 = 'LOADED' THEN NOW() ELSE loaded_at END,
        returning_at = CASE WHEN $2 = 'RETURNING' THEN NOW() ELSE returning_at END,
        arrived_at_yard_at = CASE WHEN $2 = 'ARRIVED_AT_YARD' THEN NOW() ELSE arrived_at_yard_at END,
        updated_at = NOW()
    WHERE id = $1
    RETURNING
      id,
      warehouse_id,
      container_id,
      (SELECT siglas FROM containers WHERE id = haulages.container_id) AS container_siglas,
      carrier_type,
      carrier_name,
      truck_plate,
      driver_name,
      origin,
      scheduled_at,
      agreed_cost_usd::float8 AS agreed_cost_usd,
      status,
      departed_at,
      loaded_at,
      returning_at,
      arrived_at_yard_at,
      created_at,
      updated_at
  `,
  SETTLEMENT_OWN_BY_DRIVER: `
    SELECT
      carrier_name,
      driver_name,
      COUNT(*)::int AS completed_trips,
      COALESCE(SUM(agreed_cost_usd), 0)::float8 AS total_usd
    FROM haulages
    WHERE ($1::uuid IS NULL OR warehouse_id = $1)
      AND carrier_type = 'OWN'
      AND status = 'ARRIVED_AT_YARD'
      AND (COALESCE(arrived_at_yard_at, created_at) AT TIME ZONE 'America/Caracas')::date
          BETWEEN $2::date AND $3::date
    GROUP BY carrier_name, driver_name
    ORDER BY total_usd DESC, driver_name ASC
  `,
  SETTLEMENT_THIRD_PARTY_BY_CARRIER: `
    SELECT
      carrier_name,
      COUNT(*)::int AS completed_trips,
      COALESCE(SUM(agreed_cost_usd), 0)::float8 AS total_usd
    FROM haulages
    WHERE ($1::uuid IS NULL OR warehouse_id = $1)
      AND carrier_type = 'THIRD_PARTY'
      AND status = 'ARRIVED_AT_YARD'
      AND (COALESCE(arrived_at_yard_at, created_at) AT TIME ZONE 'America/Caracas')::date
          BETWEEN $2::date AND $3::date
    GROUP BY carrier_name
    ORDER BY total_usd DESC, carrier_name ASC
  `,
} as const;

export interface HaulagesSqlFilter {
  warehouseId?: string;
  carrierType?: string;
  status?: string;
  search?: string;
  date?: string;
  cursor?: string;
  sortOrder?: 'asc' | 'desc';
  limit?: number;
}

function buildHaulagesWhere(
  filter: HaulagesSqlFilter,
  includeCursor: boolean,
): { whereClause: string; params: unknown[]; needsContainerJoin: boolean } {
  const conditions: string[] = [];
  const params: unknown[] = [];
  const needsContainerJoin = Boolean(filter.search);

  if (filter.warehouseId) {
    params.push(filter.warehouseId);
    conditions.push(`h.warehouse_id = $${params.length}::uuid`);
  }
  if (filter.carrierType) {
    params.push(filter.carrierType);
    conditions.push(`h.carrier_type = $${params.length}`);
  }
  if (filter.status) {
    params.push(filter.status);
    conditions.push(`h.status = $${params.length}`);
  }
  if (filter.search) {
    params.push(`%${filter.search}%`);
    const p = `$${params.length}`;
    conditions.push(
      `((h.truck_plate || ' ' || h.driver_name || ' ' || h.carrier_name) ILIKE ${p} OR c.siglas ILIKE ${p})`,
    );
  }
  if (filter.date) {
    params.push(filter.date);
    conditions.push(
      `(h.created_at AT TIME ZONE 'America/Caracas')::date = $${params.length}::date`,
    );
  }
  if (includeCursor && filter.cursor) {
    params.push(filter.cursor);
    const op = filter.sortOrder === 'asc' ? '>' : '<';
    conditions.push(`h.id ${op} $${params.length}::uuid`);
  }

  return {
    whereClause: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
    params,
    needsContainerJoin,
  };
}

export function buildFindAllHaulagesQuery(filter: HaulagesSqlFilter & { limit: number }): {
  sql: string;
  params: unknown[];
} {
  const dir = filter.sortOrder === 'asc' ? 'ASC' : 'DESC';
  const { whereClause, params, needsContainerJoin } = buildHaulagesWhere(filter, true);
  params.push(filter.limit);
  const limitParam = `$${params.length}`;
  const pageJoin = needsContainerJoin ? 'INNER JOIN containers c ON c.id = h.container_id' : '';

  const sql = `
    WITH page AS (
      SELECT
        h.id,
        h.warehouse_id,
        h.container_id,
        h.carrier_type,
        h.carrier_name,
        h.truck_plate,
        h.driver_name,
        h.origin,
        h.scheduled_at,
        h.agreed_cost_usd,
        h.status,
        h.departed_at,
        h.loaded_at,
        h.returning_at,
        h.arrived_at_yard_at,
        h.created_at,
        h.updated_at
      FROM haulages h
      ${pageJoin}
      ${whereClause}
      ORDER BY h.id ${dir}
      LIMIT ${limitParam}
    )
    SELECT
      p.id,
      p.warehouse_id,
      p.container_id,
      c.siglas AS container_siglas,
      p.carrier_type,
      p.carrier_name,
      p.truck_plate,
      p.driver_name,
      p.origin,
      p.scheduled_at,
      p.agreed_cost_usd::float8 AS agreed_cost_usd,
      p.status,
      p.departed_at,
      p.loaded_at,
      p.returning_at,
      p.arrived_at_yard_at,
      p.created_at,
      p.updated_at
    FROM page p
    INNER JOIN containers c ON c.id = p.container_id
    ORDER BY p.id ${dir}
  `;

  return { sql, params };
}

export function buildCountHaulagesSummaryQuery(filter: HaulagesSqlFilter): {
  sql: string;
  params: unknown[];
} {
  const { whereClause, params, needsContainerJoin } = buildHaulagesWhere(filter, false);
  const joinClause = needsContainerJoin ? 'INNER JOIN containers c ON c.id = h.container_id' : '';
  const sql = `
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE h.status <> 'ARRIVED_AT_YARD')::int AS active,
      COUNT(*) FILTER (WHERE h.carrier_type = 'OWN')::int AS own,
      COALESCE(SUM(h.agreed_cost_usd) FILTER (WHERE h.carrier_type = 'OWN' AND h.status = 'ARRIVED_AT_YARD'), 0)::float8 AS own_usd,
      COUNT(*) FILTER (WHERE h.carrier_type = 'THIRD_PARTY')::int AS third_party,
      COALESCE(SUM(h.agreed_cost_usd) FILTER (WHERE h.carrier_type = 'THIRD_PARTY'), 0)::float8 AS third_party_usd
    FROM haulages h
    ${joinClause}
    ${whereClause}
  `;
  return { sql, params };
}
