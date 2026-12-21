import { randomUUID } from 'node:crypto';

const API_BASE_URL = (
  process.env.API_BASE_URL ?? 'https://la-torre-no-inclinada-de-pizza.onrender.com/api'
).replace(/\/+$/, '');
const COUNT = Number(process.env.COUNT ?? 1000);
const CONCURRENCY = Math.max(1, Number(process.env.CONCURRENCY ?? 4));
const EMAIL = process.env.EMAIL ?? 'operaciones@test.com';
const PASSWORD = process.env.PASSWORD ?? '12345678';

const SHIPPING_LINES = [
  { prefix: 'MSCU', name: 'MSC Venezuela', vessels: ['MSC VALENCIA', 'MSC ANNA', 'MSC CARIBE'] },
  { prefix: 'MAEU', name: 'Maersk Line', vessels: ['MAERSK CARABOBO', 'MAERSK LA GUAIRA', 'MAERSK ARAGUA'] },
  { prefix: 'CMAU', name: 'CMA CGM', vessels: ['CMA CGM BOLIVAR', 'CMA CGM ORINOCO', 'CMA CGM MARACAIBO'] },
  { prefix: 'HLCU', name: 'Hapag-Lloyd', vessels: ['HAPAG PUERTO CABELLO', 'HAPAG GUANTA', 'HAPAG CARACAS'] },
  { prefix: 'EGHU', name: 'Evergreen Marine', vessels: ['EVER CARIBBEAN', 'EVER ANDES', 'EVER TROPIC'] },
];

const CONSIGNEES = [
  'Distribuidora Centro Occidente C.A.',
  'Consorcio Logístico Valencia C.A.',
  'Importadora Caracas Industrial C.A.',
  'Alimentos del Norte Venezolano S.A.',
  'Suministros Automotrices Aragua C.A.',
  'Corporación Farmacéutica Miranda S.A.',
  'Materiales y Aceros Carabobo C.A.',
  'Comercializadora Puerto Cabello C.A.',
  'Tecnología y Equipos Zulia S.A.',
  'Grupo Agroindustrial Lara C.A.',
];

const MODALITIES = ['VESSEL_SIDE', 'AGD_TRANSFER'];
const CARGO_TYPES = ['FULL', 'CONSOLIDATED'];

async function login() {
  const res = await fetch(`${API_BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  if (!res.ok) {
    throw new Error(`Login failed (${res.status}): ${await res.text()}`);
  }
  const data = await res.json();
  return data;
}

async function getWarehouseId(token, userWarehouseId) {
  if (userWarehouseId) return userWarehouseId;
  const res = await fetch(`${API_BASE_URL}/warehouses`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error(`List warehouses failed (${res.status}): ${await res.text()}`);
  }
  const warehouses = await res.json();
  if (!Array.isArray(warehouses) || warehouses.length === 0) {
    throw new Error('No warehouses available');
  }
  return warehouses[0].id;
}

async function createOne(index, token, warehouseId, runTag) {
  const line = SHIPPING_LINES[index % SHIPPING_LINES.length];
  const vessel = line.vessels[index % line.vessels.length];
  const consigneeName = CONSIGNEES[index % CONSIGNEES.length];
  const entryModality = MODALITIES[index % MODALITIES.length];
  const cargoType = CARGO_TYPES[index % CARGO_TYPES.length];
  const masterBl = `${line.prefix}${runTag}${String(index + 1).padStart(4, '0')}`;
  const voyageNumber = `V${String(100 + (index % 899))}E`;

  const payload = {
    warehouseId,
    masterBl,
    vesselName: vessel,
    voyageNumber,
    shippingLine: line.name,
    entryModality,
    cargoType,
    consigneeName,
  };

  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(`${API_BASE_URL}/expedientes`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'Idempotency-Key': randomUUID(),
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(20_000),
      });

      if (res.ok) {
        return { ok: true, status: res.status };
      }

      const text = await res.text();
      if ((res.status === 409 || res.status === 429 || res.status >= 500) && attempt < 4) {
        await new Promise((r) => setTimeout(r, 250 * attempt));
        continue;
      }
      return { ok: false, status: res.status, error: text.slice(0, 200) };
    } catch (error) {
      if (attempt < 4) {
        await new Promise((r) => setTimeout(r, 400 * attempt));
        continue;
      }
      return { ok: false, status: 0, error: String(error) };
    }
  }
  return { ok: false, status: 0, error: 'Max retries exceeded' };
}

async function main() {
  const startedAt = Date.now();
  const runTag = String(Date.now()).slice(-5);
  console.log(`Iniciando carga de ${COUNT} expedientes en ${API_BASE_URL} (concurrencia=${CONCURRENCY})...`);

  const auth = await login();
  const token = auth.accessToken;
  const warehouseId = await getWarehouseId(token, auth.user?.warehouseId);
  console.log(`Autenticado como ${auth.user?.email} (${auth.user?.role}) | warehouseId=${warehouseId}`);

  let nextIndex = 0;
  let okCount = 0;
  let failCount = 0;
  const sampleErrors = [];

  async function worker() {
    while (true) {
      const i = nextIndex++;
      if (i >= COUNT) return;

      const res = await createOne(i, token, warehouseId, runTag);
      if (res.ok) {
        okCount++;
      } else {
        failCount++;
        if (sampleErrors.length < 5) {
          sampleErrors.push({ index: i + 1, status: res.status, error: res.error });
        }
      }

      const done = okCount + failCount;
      if (done % 100 === 0 || done === COUNT) {
        const secs = ((Date.now() - startedAt) / 1000).toFixed(1);
        console.log(`Progreso: ${done}/${COUNT} (ok=${okCount}, fail=${failCount}) en ${secs}s`);
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  const totalSecs = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log(`Finalizado en ${totalSecs}s -> Creados: ${okCount}, Fallidos: ${failCount}`);
  if (sampleErrors.length > 0) {
    console.log('Ejemplos de error:', JSON.stringify(sampleErrors, null, 2));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
