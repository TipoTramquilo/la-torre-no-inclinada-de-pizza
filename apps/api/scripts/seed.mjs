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

    console.log('[seed] Sede AGD-LG y usuarios iniciales verificados (admin@agd.local / agente@aduanas.local).');
  } finally {
    await client.end();
  }
}

await main();
