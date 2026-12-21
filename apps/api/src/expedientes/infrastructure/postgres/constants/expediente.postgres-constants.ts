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
      'EXP-' || TO_CHAR(NOW() AT TIME ZONE 'America/Caracas', 'YYYY') || '-' || LPAD(nextval('expediente_correlative_seq')::text, 4, '0'),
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
  FIND_ALL: `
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
    WHERE ($1::uuid IS NULL OR e.warehouse_id = $1)
      AND ($2::uuid IS NULL OR e.customs_agent_id = $2)
      AND ($3::text IS NULL OR e.status = $3)
      AND (
        $4::text IS NULL
        OR e.correlative ILIKE '%' || $4 || '%'
        OR e.master_bl ILIKE '%' || $4 || '%'
        OR e.consignee_name ILIKE '%' || $4 || '%'
        OR e.vessel_name ILIKE '%' || $4 || '%'
      )
      AND ($5::uuid IS NULL OR e.id < $5)
    GROUP BY e.id
    ORDER BY e.id DESC
    LIMIT $6
  `,
  COUNT_SUMMARY: `
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE e.status = 'OPEN')::int AS open,
      COUNT(*) FILTER (WHERE e.status = 'SENIAT_SUBMITTED')::int AS seniat_submitted,
      COUNT(*) FILTER (WHERE e.cargo_type = 'CONSOLIDATED')::int AS consolidated
    FROM expedientes e
    WHERE ($1::uuid IS NULL OR e.warehouse_id = $1)
      AND ($2::uuid IS NULL OR e.customs_agent_id = $2)
      AND ($3::text IS NULL OR e.status = $3)
      AND (
        $4::text IS NULL
        OR e.correlative ILIKE '%' || $4 || '%'
        OR e.master_bl ILIKE '%' || $4 || '%'
        OR e.consignee_name ILIKE '%' || $4 || '%'
        OR e.vessel_name ILIKE '%' || $4 || '%'
      )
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
    ORDER BY e.vessel_name ASC, e.voyage_number ASC
  `,
} as const;
