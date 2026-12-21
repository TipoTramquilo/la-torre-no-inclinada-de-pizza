#!/usr/bin/env node
/**
 * Seed idempotente inicial para desarrollo/staging:
 * - Crea la sede principal AGD-LG ("Almacén La Guaira")
 * - Crea el usuario administrador inicial (admin@agd.local / Admin1234!)
 * - Usa el mismo formato scrypt que ScryptPasswordHasher
 */

import { randomBytes, scrypt as scryptCallback } from 'node:crypto';
import { promisify } from 'node:util';
import pg from 'pg';

const scryptAsync = promisify(scryptCallback);

const WAREHOUSE_ID = '01950000-0000-7000-8000-000000000001';
const ADMIN_USER_ID = '01950000-0000-7000-8000-000000000010';
const AGENT_USER_ID = '01950000-0000-7000-8000-000000000011';

async function hashScrypt(password) {
  const N = 32768;
  const r = 8;
  const p = 1;
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, 32, { N, r, p, maxmem: 128 * N * r * 2 });
  return `scrypt$N=${N},r=${r},p=${p}$${salt.toString('base64')}$${key.toString('base64')}`;
}

async function main() {
  const client = new pg.Client({
    host: process.env.DATABASE_HOST ?? 'localhost',
    port: Number(process.env.DATABASE_PORT ?? 5432),
    user: process.env.DATABASE_USER ?? 'almacen_user',
    password: process.env.DATABASE_PASSWORD ?? 'changeme_app_password',
    database: process.env.DATABASE_NAME ?? 'almacen_agd',
  });

  await client.connect();
  try {
    await client.query(
      `INSERT INTO warehouses (id, code, name)
       VALUES ($1, 'AGD-LG', 'Almacén La Guaira — Fondo Negro Primero')
       ON CONFLICT (code) DO NOTHING`,
      [WAREHOUSE_ID],
    );

    const adminHash = await hashScrypt(process.env.SEED_ADMIN_PASSWORD ?? 'Admin1234!');
    const agentHash = await hashScrypt(process.env.SEED_AGENT_PASSWORD ?? 'Agente1234!');
    const testHash = await hashScrypt('12345678');

    await client.query(
      `INSERT INTO users (id, email, full_name, password_hash, role, warehouse_id)
       VALUES ($1, 'admin@agd.local', 'Administrador AGD', $2, 'ADMINISTRATION', $3)
       ON CONFLICT (email) DO NOTHING`,
      [ADMIN_USER_ID, adminHash, WAREHOUSE_ID],
    );

    await client.query(
      `INSERT INTO users (id, email, full_name, password_hash, role, warehouse_id)
       VALUES ($1, 'agente@aduanas.local', 'Agente Aduanal Demo', $2, 'CUSTOMS_AGENT', $3)
       ON CONFLICT (email) DO NOTHING`,
      [AGENT_USER_ID, agentHash, WAREHOUSE_ID],
    );

    const testUsers = [
      ['01950000-0000-7000-8000-000000000021', 'operaciones@test.com', 'Operaciones Demo', 'OPERATIONS'],
      ['01950000-0000-7000-8000-000000000022', 'agente@test.com', 'Agente Aduanal Test', 'CUSTOMS_AGENT'],
      ['01950000-0000-7000-8000-000000000023', 'patio@test.com', 'Personal de Patio Demo', 'YARD_STAFF'],
      ['01950000-0000-7000-8000-000000000024', 'admin@test.com', 'Administración Demo', 'ADMINISTRATION'],
      ['01950000-0000-7000-8000-000000000025', 'gerencia@test.com', 'Gerencia Demo', 'MANAGEMENT'],
      ['01950000-0000-7000-8000-000000000026', 'directiva@test.com', 'Directiva Demo', 'EXECUTIVE'],
    ];

    for (const [id, email, fullName, role] of testUsers) {
      await client.query(
        `INSERT INTO users (id, email, full_name, password_hash, role, warehouse_id)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (email) DO NOTHING`,
        [id, email, fullName, testHash, role, WAREHOUSE_ID],
      );
    }

    await client.query(
      `INSERT INTO yard_service_catalog (id, warehouse_id, code, name, provider_type, default_provider_name, price_usd, is_active)
       VALUES
         ('01950000-0000-7000-8000-000000000201', $1, 'SRV-POS', 'Posicionamiento para reconocimiento', 'OWN', 'FNP Patio', 85.00, true),
         ('01950000-0000-7000-8000-000000000202', $1, 'SRV-APE', 'Apertura y cierre de contenedor', 'OWN', 'FNP Patio', 45.00, true),
         ('01950000-0000-7000-8000-000000000203', $1, 'SRV-VAC', 'Vaciado / desconsolidación de carga', 'OWN', 'FNP Patio', 160.00, true),
         ('01950000-0000-7000-8000-000000000204', $1, 'SRV-MNT', 'Uso de montacargas', 'OWN', 'FNP Patio', 65.00, true),
         ('01950000-0000-7000-8000-000000000205', $1, 'SRV-CUA', 'Cuadrilla / caleteros', 'THIRD_PARTY', 'Cuadrilla externa', 90.00, true),
         ('01950000-0000-7000-8000-000000000206', $1, 'SRV-PES', 'Pesaje en romana', 'OWN', 'FNP Patio', 35.00, true),
         ('01950000-0000-7000-8000-000000000207', $1, 'SRV-PRE', 'Colocación de precinto de seguridad', 'OWN', 'FNP Patio', 25.00, true),
         ('01950000-0000-7000-8000-000000000208', $1, 'SRV-REE', 'Conexión eléctrica Reefer (día)', 'OWN', 'FNP Patio', 55.00, true)
       ON CONFLICT (warehouse_id, code) DO NOTHING`,
      [WAREHOUSE_ID],
    );

    console.log(
      '[seed] Sede AGD-LG, usuarios iniciales y catálogo de servicios privados verificados.',
    );
  } finally {
    await client.end();
  }
}

await main();
