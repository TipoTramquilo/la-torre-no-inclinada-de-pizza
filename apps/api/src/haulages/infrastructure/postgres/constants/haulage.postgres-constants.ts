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
  FIND_ALL_DESC: `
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
    WHERE ($1::uuid IS NULL OR h.warehouse_id = $1)
      AND ($2::text IS NULL OR h.carrier_type = $2)
      AND ($3::text IS NULL OR h.status = $3)
      AND (
        $4::text IS NULL
        OR c.siglas ILIKE '%' || $4 || '%'
        OR h.truck_plate ILIKE '%' || $4 || '%'
        OR h.driver_name ILIKE '%' || $4 || '%'
        OR h.carrier_name ILIKE '%' || $4 || '%'
      )
      AND ($5::date IS NULL OR (h.created_at AT TIME ZONE 'America/Caracas')::date = $5::date)
      AND ($6::uuid IS NULL OR h.id < $6)
    ORDER BY h.id DESC
    LIMIT $7
  `,
  FIND_ALL_ASC: `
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
    WHERE ($1::uuid IS NULL OR h.warehouse_id = $1)
      AND ($2::text IS NULL OR h.carrier_type = $2)
      AND ($3::text IS NULL OR h.status = $3)
      AND (
        $4::text IS NULL
        OR c.siglas ILIKE '%' || $4 || '%'
        OR h.truck_plate ILIKE '%' || $4 || '%'
        OR h.driver_name ILIKE '%' || $4 || '%'
        OR h.carrier_name ILIKE '%' || $4 || '%'
      )
      AND ($5::date IS NULL OR (h.created_at AT TIME ZONE 'America/Caracas')::date = $5::date)
      AND ($6::uuid IS NULL OR h.id > $6)
    ORDER BY h.id ASC
    LIMIT $7
  `,
  COUNT_SUMMARY_SIMPLE: `
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE h.status <> 'ARRIVED_AT_YARD')::int AS active,
      COUNT(*) FILTER (WHERE h.carrier_type = 'OWN')::int AS own,
      COALESCE(SUM(h.agreed_cost_usd) FILTER (WHERE h.carrier_type = 'OWN' AND h.status = 'ARRIVED_AT_YARD'), 0)::float8 AS own_usd,
      COUNT(*) FILTER (WHERE h.carrier_type = 'THIRD_PARTY')::int AS third_party,
      COALESCE(SUM(h.agreed_cost_usd) FILTER (WHERE h.carrier_type = 'THIRD_PARTY'), 0)::float8 AS third_party_usd
    FROM haulages h
    WHERE ($1::uuid IS NULL OR h.warehouse_id = $1)
      AND ($2::text IS NULL OR h.carrier_type = $2)
      AND ($3::text IS NULL OR h.status = $3)
      AND ($4::date IS NULL OR (h.created_at AT TIME ZONE 'America/Caracas')::date = $4::date)
  `,
  COUNT_SUMMARY: `
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE h.status <> 'ARRIVED_AT_YARD')::int AS active,
      COUNT(*) FILTER (WHERE h.carrier_type = 'OWN')::int AS own,
      COALESCE(SUM(h.agreed_cost_usd) FILTER (WHERE h.carrier_type = 'OWN' AND h.status = 'ARRIVED_AT_YARD'), 0)::float8 AS own_usd,
      COUNT(*) FILTER (WHERE h.carrier_type = 'THIRD_PARTY')::int AS third_party,
      COALESCE(SUM(h.agreed_cost_usd) FILTER (WHERE h.carrier_type = 'THIRD_PARTY'), 0)::float8 AS third_party_usd
    FROM haulages h
    INNER JOIN containers c ON c.id = h.container_id
    WHERE ($1::uuid IS NULL OR h.warehouse_id = $1)
      AND ($2::text IS NULL OR h.carrier_type = $2)
      AND ($3::text IS NULL OR h.status = $3)
      AND (
        $4::text IS NULL
        OR c.siglas ILIKE '%' || $4 || '%'
        OR h.truck_plate ILIKE '%' || $4 || '%'
        OR h.driver_name ILIKE '%' || $4 || '%'
        OR h.carrier_name ILIKE '%' || $4 || '%'
      )
      AND ($5::date IS NULL OR (h.created_at AT TIME ZONE 'America/Caracas')::date = $5::date)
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
