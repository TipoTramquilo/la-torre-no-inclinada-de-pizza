export const YARD_SERVICES_SQL = {
  INSERT_SHEET: `
    INSERT INTO service_sheets (
      id,
      warehouse_id,
      container_id,
      catalog_service_id,
      sheet_number,
      service_name,
      provider_type,
      provider_name,
      quantity,
      unit_price_usd
    )
    VALUES (
      $1,
      $2,
      $3,
      $4,
      'HS-' || TO_CHAR(NOW() AT TIME ZONE 'America/Caracas', 'YYYY') || '-' || LPAD(nextval('service_sheet_correlative_seq')::text, 4, '0'),
      $5,
      $6,
      $7,
      $8,
      $9
    )
    RETURNING
      id,
      warehouse_id,
      container_id,
      (SELECT siglas FROM containers WHERE id = $3) AS container_siglas,
      catalog_service_id,
      sheet_number,
      service_name,
      provider_type,
      provider_name,
      quantity,
      unit_price_usd::float8 AS unit_price_usd,
      status,
      signed_by_seniat_at,
      signed_by_agent_at,
      signed_by_yard_at,
      created_at,
      updated_at
  `,
  FIND_SHEET_BY_ID: `
    SELECT
      s.id,
      s.warehouse_id,
      s.container_id,
      c.siglas AS container_siglas,
      s.catalog_service_id,
      s.sheet_number,
      s.service_name,
      s.provider_type,
      s.provider_name,
      s.quantity,
      s.unit_price_usd::float8 AS unit_price_usd,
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
      SELECT a.id
      FROM expediente_attachments a
      WHERE a.expediente_id = c.expediente_id
        AND a.file_name LIKE ('HojaFirmada-' || s.sheet_number || '-%')
      ORDER BY a.created_at DESC
      LIMIT 1
    ) signed_att ON TRUE
    WHERE s.id = $1
  `,
  FIND_ALL_SHEETS_DESC: `
    SELECT
      s.id,
      s.warehouse_id,
      s.container_id,
      c.siglas AS container_siglas,
      s.catalog_service_id,
      s.sheet_number,
      s.service_name,
      s.provider_type,
      s.provider_name,
      s.quantity,
      s.unit_price_usd::float8 AS unit_price_usd,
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
      SELECT a.id
      FROM expediente_attachments a
      WHERE a.expediente_id = c.expediente_id
        AND a.file_name LIKE ('HojaFirmada-' || s.sheet_number || '-%')
      ORDER BY a.created_at DESC
      LIMIT 1
    ) signed_att ON TRUE
    WHERE ($1::uuid IS NULL OR s.warehouse_id = $1)
      AND ($2::text IS NULL OR s.status = $2)
      AND (
        $3::text IS NULL
        OR s.sheet_number ILIKE '%' || $3 || '%'
        OR c.siglas ILIKE '%' || $3 || '%'
        OR s.service_name ILIKE '%' || $3 || '%'
      )
      AND ($4::uuid IS NULL OR s.id < $4)
    ORDER BY s.id DESC
    LIMIT $5
  `,
  FIND_ALL_SHEETS_ASC: `
    SELECT
      s.id,
      s.warehouse_id,
      s.container_id,
      c.siglas AS container_siglas,
      s.catalog_service_id,
      s.sheet_number,
      s.service_name,
      s.provider_type,
      s.provider_name,
      s.quantity,
      s.unit_price_usd::float8 AS unit_price_usd,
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
      SELECT a.id
      FROM expediente_attachments a
      WHERE a.expediente_id = c.expediente_id
        AND a.file_name LIKE ('HojaFirmada-' || s.sheet_number || '-%')
      ORDER BY a.created_at DESC
      LIMIT 1
    ) signed_att ON TRUE
    WHERE ($1::uuid IS NULL OR s.warehouse_id = $1)
      AND ($2::text IS NULL OR s.status = $2)
      AND (
        $3::text IS NULL
        OR s.sheet_number ILIKE '%' || $3 || '%'
        OR c.siglas ILIKE '%' || $3 || '%'
        OR s.service_name ILIKE '%' || $3 || '%'
      )
      AND ($4::uuid IS NULL OR s.id > $4)
    ORDER BY s.id ASC
    LIMIT $5
  `,
  COUNT_SUMMARY: `
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE s.status <> 'SIGNED')::int AS pending,
      COUNT(*) FILTER (WHERE s.status = 'SIGNED')::int AS signed,
      COALESCE(SUM(s.quantity * s.unit_price_usd), 0)::float8 AS total_usd
    FROM service_sheets s
    INNER JOIN containers c ON c.id = s.container_id
    WHERE ($1::uuid IS NULL OR s.warehouse_id = $1)
      AND ($2::text IS NULL OR s.status = $2)
      AND (
        $3::text IS NULL
        OR s.sheet_number ILIKE '%' || $3 || '%'
        OR c.siglas ILIKE '%' || $3 || '%'
        OR s.service_name ILIKE '%' || $3 || '%'
      )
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
    RETURNING
      id,
      warehouse_id,
      container_id,
      (SELECT siglas FROM containers WHERE id = service_sheets.container_id) AS container_siglas,
      catalog_service_id,
      sheet_number,
      service_name,
      provider_type,
      provider_name,
      quantity,
      unit_price_usd::float8 AS unit_price_usd,
      status,
      signed_by_seniat_at,
      signed_by_agent_at,
      signed_by_yard_at,
      created_at,
      updated_at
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
    WHERE ($1::uuid IS NULL OR warehouse_id = $1)
      AND ($2::boolean = TRUE OR is_active = TRUE)
    ORDER BY provider_type ASC, name ASC
  `,
} as const;
