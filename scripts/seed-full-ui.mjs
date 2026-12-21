import { randomUUID } from 'node:crypto';

const API = (
  process.env.API_BASE_URL ?? 'https://la-torre-no-inclinada-de-pizza.onrender.com/api'
).replace(/\/+$/, '');

const RUN = String(Date.now()).slice(-5);
const PDF_B64 = Buffer.from(
  '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n',
).toString('base64');

async function req(method, path, token, body) {
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    headers['Idempotency-Key'] = randomUUID();
  }
  const res = await fetch(`${API}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(25_000),
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { ok: res.ok, status: res.status, data: json };
}

async function login(email, password = '12345678') {
  const res = await req('POST', '/auth/login', null, { email, password });
  if (!res.ok) throw new Error(`Login failed for ${email}: ${res.status} ${JSON.stringify(res.data)}`);
  return res.data;
}

const stats = {
  agentExpedientes: 0,
  attachments: 0,
  houseBls: 0,
  seniatRequests: 0,
  containers: 0,
  haulages: 0,
  milestones: 0,
  receivedInYard: 0,
  customsChannels: 0,
  positioningBatches: 0,
  serviceSheets: 0,
  signatures: 0,
  sealingActs: 0,
  tariffs: 0,
  preliquidations: 0,
  settledPreliquidations: 0,
  exitPasses: 0,
  users: 0,
};

async function main() {
  console.log(`=== Poblando todos los módulos en ${API} (run=${RUN}) ===`);

  const [opsAuth, patioAuth, adminAuth, agentAuth] = await Promise.all([
    login('operaciones@test.com'),
    login('patio@test.com'),
    login('admin@test.com'),
    login('agente@test.com'),
  ]);

  const opsToken = opsAuth.accessToken;
  const patioToken = patioAuth.accessToken;
  const adminToken = adminAuth.accessToken;
  const agentToken = agentAuth.accessToken;

  const whRes = await req('GET', '/warehouses', opsToken);
  const warehouseId = opsAuth.user?.warehouseId ?? whRes.data?.[0]?.id;
  if (!warehouseId) throw new Error('No warehouseId found');
  console.log(`Sede activa: ${warehouseId}`);

  // 1. Agente Aduanal: 6 expedientes propios + 3 adjuntos PDF
  const agentExpIds = [];
  const agentExps = [
    { bl: `AGNT${RUN}01`, vessel: 'MSC VALENCIA', voyage: 'V601E', line: 'MSC Venezuela', mod: 'VESSEL_SIDE', cargo: 'FULL', cons: 'Importadora Pacífico Sur C.A.' },
    { bl: `AGNT${RUN}02`, vessel: 'MAERSK CARABOBO', voyage: 'V602N', line: 'Maersk Line', mod: 'AGD_TRANSFER', cargo: 'CONSOLIDATED', cons: 'Consorcio Aduanal Central C.A.' },
    { bl: `AGNT${RUN}03`, vessel: 'CMA CGM BOLIVAR', voyage: 'V603S', line: 'CMA CGM', mod: 'VESSEL_SIDE', cargo: 'FULL', cons: 'Alimentos Andinos C.A.' },
    { bl: `AGNT${RUN}04`, vessel: 'HAPAG GUANTA', voyage: 'V604W', line: 'Hapag-Lloyd', mod: 'AGD_TRANSFER', cargo: 'CONSOLIDATED', cons: 'Ferretería Industrial Lara C.A.' },
    { bl: `AGNT${RUN}05`, vessel: 'EVER CARIBBEAN', voyage: 'V605E', line: 'Evergreen Marine', mod: 'VESSEL_SIDE', cargo: 'FULL', cons: 'Insumos Médicos Caracas S.A.' },
    { bl: `AGNT${RUN}06`, vessel: 'MSC ANNA', voyage: 'V606N', line: 'MSC Venezuela', mod: 'VESSEL_SIDE', cargo: 'CONSOLIDATED', cons: 'Repuestos Carabobo C.A.' },
  ];

  for (let i = 0; i < agentExps.length; i++) {
    const e = agentExps[i];
    const r = await req('POST', '/expedientes', agentToken, {
      warehouseId,
      masterBl: e.bl,
      vesselName: e.vessel,
      voyageNumber: e.voyage,
      shippingLine: e.line,
      entryModality: e.mod,
      cargoType: e.cargo,
      consigneeName: e.cons,
    });
    if (r.ok && r.data?.id) {
      stats.agentExpedientes++;
      agentExpIds.push({ id: r.data.id, cargoType: e.cargo, bl: e.bl });
      if (i < 3) {
        const att = await req('POST', `/documents/expedientes/${r.data.id}/attachments`, agentToken, {
          warehouseId,
          documentKind: i === 0 ? 'MASTER_BL' : i === 1 ? 'LETTER' : 'SENIAT_LIST',
          fileName: `doc-${e.bl.toLowerCase()}.pdf`,
          contentBase64: PDF_B64,
        });
        if (att.ok) stats.attachments++;
      }
    }
  }

  // Obtener expedientes recientes de Operaciones para completar 20 objetivos
  const listExpRes = await req('GET', '/expedientes?limit=20', opsToken);
  const recentExps = listExpRes.data?.items ?? [];
  const targetExps = [
    ...agentExpIds,
    ...recentExps
      .filter((x) => !agentExpIds.some((a) => a.id === x.id))
      .slice(0, 14)
      .map((x) => ({ id: x.id, cargoType: x.cargoType, bl: x.masterBl })),
  ];

  // 2. Operaciones: House BLs + Trámites SENIAT + 24 Contenedores
  const prefixes = ['MSCU', 'MAEU', 'CMAU', 'HLCU', 'TCLU', 'OOLU'];
  const containers = [];

  for (let i = 0; i < targetExps.length; i++) {
    const exp = targetExps[i];
    if (exp.cargoType === 'CONSOLIDATED') {
      const hbl = await req('POST', `/expedientes/${exp.id}/house-bls`, opsToken, {
        houseBlNumber: `HBL-${RUN}-${String(i + 1).padStart(2, '0')}`,
        consigneeName: `Sub-Consignatario Valencia ${i + 1} C.A.`,
        description: 'Mercancía general consolidada paletizada',
      });
      if (hbl.ok) stats.houseBls++;
    }

    if (i < 10) {
      const sen = await req('PATCH', `/expedientes/${exp.id}/seniat-request`, opsToken, {
        seniatRequestNumber: `SEN-${RUN}-${String(i + 1).padStart(3, '0')}`,
      });
      if (sen.ok) stats.seniatRequests++;
    }

    const numContainers = i < 4 ? 2 : 1;
    for (let c = 0; c < numContainers; c++) {
      const idx = containers.length + 1;
      const siglas = `${prefixes[idx % prefixes.length]}${String(1000000 + Number(RUN) * 10 + idx).slice(-7)}`;
      const seal = `SL-${RUN}-${String(idx).padStart(3, '0')}`;
      const cr = await req('POST', '/containers', opsToken, {
        warehouseId,
        expedienteId: exp.id,
        siglas,
        expectedSealCode: seal,
      });
      if (cr.ok && cr.data?.id) {
        stats.containers++;
        containers.push({ id: cr.data.id, siglas, expectedSealCode: seal });
      }
    }
  }
  console.log(`Expedientes agente=${stats.agentExpedientes}, HBL=${stats.houseBls}, SENIAT=${stats.seniatRequests}, Contenedores=${stats.containers}`);

  // 3. Personal de Patio: 16 Acarreos + Hitos + 18 Recepciones en Patio
  const carriers = [
    { type: 'OWN', name: 'Flota Propia FNP' },
    { type: 'THIRD_PARTY', name: 'Transporte Carabobo Express C.A.' },
    { type: 'THIRD_PARTY', name: 'Logística Puerto Cabello S.A.' },
    { type: 'OWN', name: 'Flota Propia FNP' },
  ];
  const drivers = ['José Pérez', 'Luis Ramírez', 'Pedro González', 'Miguel Torres', 'Andrés Silva', 'Carlos Rojas'];

  for (let i = 0; i < Math.min(16, containers.length); i++) {
    const c = containers[i];
    const carrier = carriers[i % carriers.length];
    const hr = await req('POST', '/haulages', patioToken, {
      warehouseId,
      containerId: c.id,
      carrierType: carrier.type,
      carrierName: carrier.name,
      truckPlate: `A${String(10 + i)}B${String(20 + i)}C`,
      driverName: drivers[i % drivers.length],
      agreedCostUsd: carrier.type === 'OWN' ? 180 : 320 + (i % 4) * 25,
    });
    if (hr.ok && hr.data?.id) {
      stats.haulages++;
      // Avanzar hitos de forma variada para ver todos los estados
      const milestonesToRun =
        i < 6
          ? ['DEPARTED', 'LOADED', 'RETURNING', 'ARRIVED_AT_YARD']
          : i < 10
            ? ['DEPARTED', 'LOADED', 'RETURNING']
            : i < 13
              ? ['DEPARTED', 'LOADED']
              : i < 15
                ? ['DEPARTED']
                : [];
      for (const m of milestonesToRun) {
        const mr = await req('PATCH', `/haulages/${hr.data.id}/milestone`, patioToken, { milestone: m });
        if (mr.ok) stats.milestones++;
      }
    }
  }

  // Recibir 18 contenedores en patio (2 con discrepancia de precinto)
  const zones = ['A', 'B', 'C'];
  const receivedContainers = [];
  for (let i = 0; i < Math.min(18, containers.length); i++) {
    const c = containers[i];
    const slot = `${zones[i % 3]}-${String(Math.floor(i / 3) + 1).padStart(2, '0')}-${(i % 2) + 1}`;
    const hasDiscrepancy = i === 3 || i === 11;
    const rr = await req('POST', `/containers/${c.id}/receive`, patioToken, {
      observedSiglas: c.siglas,
      observedSealCode: hasDiscrepancy ? `DIFF-${c.expectedSealCode}` : c.expectedSealCode,
      yardSlot: slot,
      notes: hasDiscrepancy ? 'Precinto físico distinto al manifestado en BL — reportado.' : 'Recepción conforme en patio.',
    });
    if (rr.ok) {
      stats.receivedInYard++;
      receivedContainers.push(c);
    }
  }
  console.log(`Acarreos=${stats.haulages}, Hitos=${stats.milestones}, Recibidos en patio=${stats.receivedInYard}`);

  // 4. Operaciones: Canales Aduaneros (VERDE/AMARILLO/ROJO) + 3 Lotes de Posicionamiento
  const channels = ['GREEN', 'YELLOW', 'RED'];
  for (let i = 0; i < Math.min(14, receivedContainers.length); i++) {
    const c = receivedContainers[i];
    const ch = await req('PATCH', `/customs-channel/containers/${c.id}`, opsToken, {
      channel: channels[i % 3],
    });
    if (ch.ok) stats.customsChannels++;
  }

  const today = new Date().toISOString().slice(0, 10);
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  for (let b = 0; b < 3; b++) {
    const slice = receivedContainers.slice(b * 4, b * 4 + 4).map((c) => c.siglas);
    if (slice.length === 0) continue;
    const pb = await req('POST', '/customs-channel/positioning', opsToken, {
      warehouseId,
      scheduledFor: b === 0 ? today : tomorrow,
      sourceFileName: `posicionamiento-seniat-lote-${b + 1}.xlsx`,
      siglasList: slice,
    });
    if (pb.ok) stats.positioningBatches++;
  }

  // 5. Personal de Patio: 12 Hojas de Servicios + Firmas + 6 Actas de Precintaje
  const services = [
    { name: 'Posicionamiento para reconocimiento físico', type: 'OWN', prov: 'Cuadrilla Patio FNP', price: 140 },
    { name: 'Apertura y cierre de contenedor en zona estéril', type: 'OWN', prov: 'Cuadrilla Patio FNP', price: 85 },
    { name: 'Vaciado parcial y conteo físico de bultos', type: 'THIRD_PARTY', prov: 'Estibadores del Puerto C.A.', price: 220 },
    { name: 'Conexión y monitoreo eléctrico Reefer (24h)', type: 'OWN', prov: 'Mantenimiento FNP', price: 95 },
  ];

  for (let i = 0; i < Math.min(12, receivedContainers.length); i++) {
    const c = receivedContainers[i];
    const svc = services[i % services.length];
    const sr = await req('POST', '/yard-services/sheets', patioToken, {
      warehouseId,
      containerId: c.id,
      serviceName: svc.name,
      providerType: svc.type,
      providerName: svc.prov,
      quantity: 1 + (i % 2),
      unitPriceUsd: svc.price,
    });
    if (sr.ok && sr.data?.id) {
      stats.serviceSheets++;
      const sigRoles =
        i < 4
          ? ['SENIAT', 'CUSTOMS_AGENT', 'YARD_SUPERVISOR']
          : i < 8
            ? ['SENIAT', 'YARD_SUPERVISOR']
            : [];
      for (const role of sigRoles) {
        const sg = await req('PATCH', `/yard-services/sheets/${sr.data.id}/sign`, patioToken, {
          signatureRole: role,
        });
        if (sg.ok) stats.signatures++;
      }
    }

    if (i < 6) {
      const sa = await req('POST', '/yard-services/sealing-acts', patioToken, {
        warehouseId,
        containerId: c.id,
        previousSealCode: c.expectedSealCode,
        newSealCode: `NEW-SL-${RUN}-${String(i + 1).padStart(3, '0')}`,
        reason: 'Re-precintaje posterior a reconocimiento físico SENIAT.',
      });
      if (sa.ok) stats.sealingActs++;
    }
  }
  console.log(`Canales=${stats.customsChannels}, Lotes Posic=${stats.positioningBatches}, Hojas=${stats.serviceSheets}, Firmas=${stats.signatures}, Precintajes=${stats.sealingActs}`);

  // 6. Administración: Tarifas + 14 Preliquidaciones (6 saldadas) + 4 Pases de Salida + 3 Usuarios
  const newTariffs = [
    { code: `RECON_FIS_${RUN}`, name: 'Reconocimiento físico en patio', priceUsd: 140 },
    { code: `PRECINT_${RUN}`, name: 'Servicio de precintaje oficial', priceUsd: 45 },
    { code: `REEFER_DIA_${RUN}`, name: 'Energía y monitoreo Reefer diario', priceUsd: 95 },
  ];
  for (const t of newTariffs) {
    const tr = await req('POST', '/preliquidations/tariffs', adminToken, {
      warehouseId,
      code: t.code,
      name: t.name,
      priceUsd: t.priceUsd,
    });
    if (tr.ok) stats.tariffs++;
  }

  for (let i = 0; i < Math.min(14, receivedContainers.length); i++) {
    const c = receivedContainers[i];
    const pr = await req('POST', '/preliquidations', adminToken, {
      warehouseId,
      containerId: c.id,
      storageUsd: 100 + (i % 3) * 50,
      extraStorageUsd: i % 2 === 0 ? 45 : 0,
      servicesUsd: 140 + (i % 4) * 35,
      bolipuertosUsd: 80,
      discountUsd: i % 5 === 0 ? 25 : 0,
    });
    if (pr.ok && pr.data?.id) {
      stats.preliquidations++;
      if (i < 6) {
        const st = await req('POST', `/preliquidations/${pr.data.id}/settle`, adminToken, {
          paymentReference: `TRF-BNC-${RUN}-${String(i + 1).padStart(3, '0')}`,
        });
        if (st.ok) {
          stats.settledPreliquidations++;
          if (i < 4) {
            const ep = await req('POST', `/containers/${c.id}/exit-pass`, adminToken, {
              planilla84Number: `P84-${RUN}-${String(i + 1).padStart(4, '0')}`,
              exitPassNumber: `PS-${RUN}-${String(i + 1).padStart(4, '0')}`,
            });
            if (ep.ok) stats.exitPasses++;
          }
        }
      }
    }
  }

  const extraUsers = [
    { email: `supervisor.patio.${RUN}@fnp.local`, fullName: 'Ricardo Vargas', role: 'YARD_STAFF', warehouseId },
    { email: `analista.ops.${RUN}@fnp.local`, fullName: 'Valentina Herrera', role: 'OPERATIONS', warehouseId },
    { email: `facturacion.${RUN}@fnp.local`, fullName: 'Gabriela Castillo', role: 'ADMINISTRATION', warehouseId },
  ];
  for (const u of extraUsers) {
    const ur = await req('POST', '/auth/users', adminToken, { ...u, password: 'Password123!' });
    if (ur.ok) stats.users++;
  }

  console.log('\n=== RESUMEN FINAL ===');
  console.log(JSON.stringify(stats, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
