export const WAREHOUSE_SQL = {
  FIND_ALL: `
    SELECT id, code, name, is_active, created_at
    FROM warehouses
    ORDER BY name ASC
  `,
  INSERT: `
    INSERT INTO warehouses (id, code, name)
    VALUES ($1, $2, $3)
    RETURNING id, code, name, is_active, created_at
  `,
} as const;
