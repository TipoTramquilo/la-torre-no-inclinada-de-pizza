export const PORT_SQL = {
  FIND_ALL: `
    SELECT id, code, name, city, is_active, created_at
    FROM ports
    ORDER BY name ASC
  `,
  INSERT: `
    INSERT INTO ports (id, code, name, city)
    VALUES ($1, $2, $3, $4)
    RETURNING id, code, name, city, is_active, created_at
  `,
  UPDATE: `
    UPDATE ports
    SET code = COALESCE($2, code),
        name = COALESCE($3, name),
        city = CASE WHEN $4::boolean THEN $5 ELSE city END,
        is_active = COALESCE($6, is_active),
        updated_at = NOW()
    WHERE id = $1
    RETURNING id, code, name, city, is_active, created_at
  `,
} as const;
