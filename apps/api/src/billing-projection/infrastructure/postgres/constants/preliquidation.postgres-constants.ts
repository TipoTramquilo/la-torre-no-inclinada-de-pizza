export const PRELIQUIDATION_SQL = {
  INSERT: `
    INSERT INTO preliquidations (
      id,
      warehouse_id,
      container_id,
      correlative,
      storage_usd,
      extra_storage_usd,
      services_usd,
      bolipuertos_usd,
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
      'PRE-' || TO_CHAR(NOW() AT TIME ZONE 'America/Caracas', 'YYYY') || '-' || LPAD(nextval('preliquidation_correlative_seq')::text, 4, '0'),
      $4,
      $5,
      $6,
      $7,
      $8,
      $9,
      $10,
      $11::date,
      $12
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
      bolipuertos_usd::float8 AS bolipuertos_usd,
      discount_usd::float8 AS discount_usd,
      total_usd::float8 AS total_usd,
      exchange_rate_bcv::float8 AS exchange_rate_bcv,
      TO_CHAR(exchange_rate_date, 'YYYY-MM-DD') AS exchange_rate_date,
      total_ves::float8 AS total_ves,
      status,
      payment_reference,
      settled_at,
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
      p.bolipuertos_usd::float8 AS bolipuertos_usd,
      p.discount_usd::float8 AS discount_usd,
      p.total_usd::float8 AS total_usd,
      p.exchange_rate_bcv::float8 AS exchange_rate_bcv,
      TO_CHAR(p.exchange_rate_date, 'YYYY-MM-DD') AS exchange_rate_date,
      p.total_ves::float8 AS total_ves,
      p.status,
      p.payment_reference,
      p.settled_at,
      p.created_at,
      p.updated_at
    FROM preliquidations p
    INNER JOIN containers c ON c.id = p.container_id
    WHERE p.id = $1
  `,
  FIND_ALL_DESC: `
    SELECT
      p.id,
      p.warehouse_id,
      p.container_id,
      c.siglas AS container_siglas,
      p.correlative,
      p.storage_usd::float8 AS storage_usd,
      p.extra_storage_usd::float8 AS extra_storage_usd,
      p.services_usd::float8 AS services_usd,
      p.bolipuertos_usd::float8 AS bolipuertos_usd,
      p.discount_usd::float8 AS discount_usd,
      p.total_usd::float8 AS total_usd,
      p.exchange_rate_bcv::float8 AS exchange_rate_bcv,
      TO_CHAR(p.exchange_rate_date, 'YYYY-MM-DD') AS exchange_rate_date,
      p.total_ves::float8 AS total_ves,
      p.status,
      p.payment_reference,
      p.settled_at,
      p.created_at,
      p.updated_at
    FROM preliquidations p
    INNER JOIN containers c ON c.id = p.container_id
    INNER JOIN expedientes e ON e.id = c.expediente_id
    WHERE ($1::uuid IS NULL OR p.warehouse_id = $1)
      AND ($2::uuid IS NULL OR e.customs_agent_id = $2)
      AND ($3::text IS NULL OR p.status = $3)
      AND (
        $4::text IS NULL
        OR (p.correlative || ' ' || COALESCE(p.payment_reference, '')) ILIKE '%' || $4 || '%'
        OR c.siglas ILIKE '%' || $4 || '%'
      )
      AND ($5::uuid IS NULL OR p.id < $5)
    ORDER BY p.id DESC
    LIMIT $6
  `,
  FIND_ALL_ASC: `
    SELECT
      p.id,
      p.warehouse_id,
      p.container_id,
      c.siglas AS container_siglas,
      p.correlative,
      p.storage_usd::float8 AS storage_usd,
      p.extra_storage_usd::float8 AS extra_storage_usd,
      p.services_usd::float8 AS services_usd,
      p.bolipuertos_usd::float8 AS bolipuertos_usd,
      p.discount_usd::float8 AS discount_usd,
      p.total_usd::float8 AS total_usd,
      p.exchange_rate_bcv::float8 AS exchange_rate_bcv,
      TO_CHAR(p.exchange_rate_date, 'YYYY-MM-DD') AS exchange_rate_date,
      p.total_ves::float8 AS total_ves,
      p.status,
      p.payment_reference,
      p.settled_at,
      p.created_at,
      p.updated_at
    FROM preliquidations p
    INNER JOIN containers c ON c.id = p.container_id
    INNER JOIN expedientes e ON e.id = c.expediente_id
    WHERE ($1::uuid IS NULL OR p.warehouse_id = $1)
      AND ($2::uuid IS NULL OR e.customs_agent_id = $2)
      AND ($3::text IS NULL OR p.status = $3)
      AND (
        $4::text IS NULL
        OR (p.correlative || ' ' || COALESCE(p.payment_reference, '')) ILIKE '%' || $4 || '%'
        OR c.siglas ILIKE '%' || $4 || '%'
      )
      AND ($5::uuid IS NULL OR p.id > $5)
    ORDER BY p.id ASC
    LIMIT $6
  `,
  COUNT_SUMMARY: `
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE p.status = 'ISSUED')::int AS issued,
      COUNT(*) FILTER (WHERE p.status = 'SETTLED')::int AS settled,
      COALESCE(SUM(p.total_usd) FILTER (WHERE p.status IN ('ISSUED', 'SETTLED')), 0)::float8 AS total_usd
    FROM preliquidations p
    INNER JOIN containers c ON c.id = p.container_id
    INNER JOIN expedientes e ON e.id = c.expediente_id
    WHERE ($1::uuid IS NULL OR p.warehouse_id = $1)
      AND ($2::uuid IS NULL OR e.customs_agent_id = $2)
      AND ($3::text IS NULL OR p.status = $3)
      AND (
        $4::text IS NULL
        OR (p.correlative || ' ' || COALESCE(p.payment_reference, '')) ILIKE '%' || $4 || '%'
        OR c.siglas ILIKE '%' || $4 || '%'
      )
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
      bolipuertos_usd::float8 AS bolipuertos_usd,
      discount_usd::float8 AS discount_usd,
      total_usd::float8 AS total_usd,
      exchange_rate_bcv::float8 AS exchange_rate_bcv,
      TO_CHAR(exchange_rate_date, 'YYYY-MM-DD') AS exchange_rate_date,
      total_ves::float8 AS total_ves,
      status,
      payment_reference,
      settled_at,
      created_at,
      updated_at
  `,
  INSERT_TARIFF: `
    INSERT INTO tariff_rates (id, warehouse_id, code, name, price_usd)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING id, warehouse_id, code, name, price_usd::float8 AS price_usd, is_active, created_at
  `,
  LIST_TARIFFS: `
    SELECT id, warehouse_id, code, name, price_usd::float8 AS price_usd, is_active, created_at
    FROM tariff_rates
    WHERE ($1::uuid IS NULL OR warehouse_id = $1)
      AND is_active = TRUE
    ORDER BY code ASC
  `,
  PROJECTED_BALANCE: `
    SELECT
      COALESCE((
        SELECT SUM(total_usd)::float8
        FROM preliquidations
        WHERE ($1::uuid IS NULL OR warehouse_id = $1)
          AND status IN ('ISSUED', 'SETTLED')
      ), 0) AS projected_revenue_usd,
      (
        COALESCE((
          SELECT SUM(agreed_cost_usd)::float8
          FROM haulages
          WHERE ($1::uuid IS NULL OR warehouse_id = $1)
            AND carrier_type = 'THIRD_PARTY'
        ), 0)
        +
        COALESCE((
          SELECT SUM(quantity * unit_price_usd)::float8
          FROM service_sheets
          WHERE ($1::uuid IS NULL OR warehouse_id = $1)
            AND provider_type = 'THIRD_PARTY'
        ), 0)
      ) AS projected_expense_usd
  `,
} as const;
