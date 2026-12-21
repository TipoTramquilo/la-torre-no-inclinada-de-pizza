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
  if (!res.ok) throw new Error(`Login failed for ${email}: ${res.status}`);
  return res.data;
}

async function main() {
  console.log(`=== Poblando variedad, SIDUNEA, Pases de Salida y Facturas en ${API} (run=${RUN}) ===`);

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

  const stats = {
    warehouses: 0,
    agentExpedientes: 0,
    attachments: 0,
    siduneaRelocations: 0,
    exitPasses: 0,
    extraContainers: 0,
    extraHaulages: 0,
    extraServiceSheets: 0,
    extraSealingActs: 0,
    extraPreliquidations: 0,
    settledWithInvoice: 0,
    extraTariffs: 0,
    extraUsers: 0,
  };

  // 1. Crear sede secundaria La Guaira (si no existe)
  const whCreate = await req('POST', '/warehouses', adminToken, {
    code: 'FNP-LGR',
    name: 'Patio Auxiliar La Guaira',
  });
  if (whCreate.ok) stats.warehouses++;

  const whRes = await req('GET', '/warehouses', opsToken);
  const mainWarehouseId = opsAuth.user?.warehouseId ?? whRes.data?.[0]?.id;

  // 2. Relocalización SIDUNEA + Pases de Salida (Planilla 84 + Pase de Salida) en contenedores ya en patio
  const contRes = await req('GET', '/containers', opsToken);
  const allContainers = Array.isArray(contRes.data) ? contRes.data : [];
  const inYard = allContainers.filter((c) => c.status === 'IN_YARD' || c.status === 'IN_INSPECTION');

  for (let i = 0; i < Math.min(12, inYard.length); i++) {
    const c = inYard[i];
    const sid = await req('PATCH', `/containers/${c.id}/sidunea-relocation`, opsToken, {
      siduneaReference: `SID-2026-PC-${RUN}-${String(i + 1).padStart(3, '0')}`,
    });
    if (sid.ok) {
      stats.siduneaRelocations++;
      if (i < 6) {
        const ep = await req('POST', `/containers/${c.id}/exit-pass`, adminToken, {
          planilla84Number: `P84-2026-${RUN}${String(i + 1).padStart(2, '0')}`,
          exitPassNumber: `PS-FNP-2026-${RUN}${String(i + 1).padStart(2, '0')}`,
        });
        if (ep.ok) stats.exitPasses++;
      }
    }
  }

  // 3. Crear 5 expedientes más para el Agente Aduanal + adjuntos variados + contenedores + preliquidaciones con facturas
  const docKinds = ['LETTER', 'MASTER_BL', 'HOUSE_BL', 'SENIAT_LIST', 'OTHER'];
  const agentBatch = [
    { bl: `ZIMU${RUN}11`, vessel: 'ZIM CARIBBEAN', voyage: 'V710W', line: 'ZIM Integrated', mod: 'VESSEL_SIDE', cargo: 'FULL', cons: 'Automotriz del Centro C.A.' },
    { bl: `OOLU${RUN}12`, vessel: 'OOCL VENEZUELA', voyage: 'V711E', line: 'OOCL', mod: 'AGD_TRANSFER', cargo: 'CONSOLIDATED', cons: 'Químicos y Polímeros Aragua S.A.' },
    { bl: `COSU${RUN}13`, vessel: 'COSCO SHIPPING ANDES', voyage: 'V712N', line: 'COSCO Shipping', mod: 'VESSEL_SIDE', cargo: 'FULL', cons: 'Electrodomésticos Bolívar C.A.' },
    { bl: `ONEU${RUN}14`, vessel: 'ONE TROPICANA', voyage: 'V713S', line: 'ONE Line', mod: 'AGD_TRANSFER', cargo: 'CONSOLIDATED', cons: 'Textiles y Confecciones Miranda C.A.' },
    { bl: `HLXU${RUN}15`, vessel: 'HAPAG LLOYD EXPRESS', voyage: 'V714E', line: 'Hapag-Lloyd', mod: 'VESSEL_SIDE', cargo: 'FULL', cons: 'Equipos Médicos Occidente S.A.' },
  ];

  const invoiceBanks = [
    'FAC-00019201 · TRF-BANESCO-884120',
    'FAC-00019202 · TRF-MERCANTIL-551904',
    'FAC-00019203 · TRF-BNC-773019',
    'FAC-00019204 · TRF-PROVINCIAL-442811',
    'FAC-00019205 · ZELLE-BOFA-992104',
  ];

  const newAgentContainers = [];
  for (let i = 0; i < agentBatch.length; i++) {
    const e = agentBatch[i];
    const er = await req('POST', '/expedientes', agentToken, {
      warehouseId: mainWarehouseId,
      masterBl: e.bl,
      vesselName: e.vessel,
      voyageNumber: e.voyage,
      shippingLine: e.line,
      entryModality: e.mod,
      cargoType: e.cargo,
      consigneeName: e.cons,
    });
    if (er.ok && er.data?.id) {
      stats.agentExpedientes++;
      // Subir 2 adjuntos por expediente
      for (let d = 0; d < 2; d++) {
        const kind = docKinds[(i + d) % docKinds.length];
        const att = await req('POST', `/documents/expedientes/${er.data.id}/attachments`, agentToken, {
          warehouseId: mainWarehouseId,
          documentKind: kind,
          fileName: `${kind.toLowerCase()}-${e.bl.toLowerCase()}.pdf`,
          contentBase64: PDF_B64,
        });
        if (att.ok) stats.attachments++;
      }

      // Operaciones registra contenedor y trámite SENIAT para ese expediente del agente
      await req('PATCH', `/expedientes/${er.data.id}/seniat-request`, opsToken, {
        seniatRequestNumber: `SEN-AG-${RUN}-${String(i + 1).padStart(3, '0')}`,
      });

      const siglas = `${e.bl.slice(0, 4)}${String(3000000 + Number(RUN) * 10 + i).slice(-7)}`;
      const seal = `SL-AG-${RUN}-${String(i + 1).padStart(2, '0')}`;
      const cr = await req('POST', '/containers', opsToken, {
        warehouseId: mainWarehouseId,
        expedienteId: er.data.id,
        siglas,
        expectedSealCode: seal,
      });
      if (cr.ok && cr.data?.id) {
        stats.extraContainers++;
        newAgentContainers.push({ id: cr.data.id, siglas, seal });

        // Acarreo + recepción en patio
        const hr = await req('POST', '/haulages', patioToken, {
          warehouseId: mainWarehouseId,
          containerId: cr.data.id,
          carrierType: i % 2 === 0 ? 'OWN' : 'THIRD_PARTY',
          carrierName: i % 2 === 0 ? 'Flota Propia FNP' : 'Transportes Marítimos Unidos C.A.',
          truckPlate: `A9${i}K${30 + i}V`,
          driverName: ['Héctor Morales', 'Rafael Medina', 'Óscar Delgado', 'Fernando León', 'Javier Ríos'][i],
          agreedCostUsd: 240 + i * 30,
        });
        if (hr.ok && hr.data?.id) {
          stats.extraHaulages++;
          for (const m of ['DEPARTED', 'LOADED', 'RETURNING', 'ARRIVED_AT_YARD']) {
            await req('PATCH', `/haulages/${hr.data.id}/milestone`, patioToken, { milestone: m });
          }
        }

        await req('POST', `/containers/${cr.data.id}/receive`, patioToken, {
          observedSiglas: siglas,
          observedSealCode: seal,
          yardSlot: `D-${String(i + 1).padStart(2, '0')}-1`,
          notes: 'Ingreso prioritario de agente aduanal sin novedades.',
        });

        // Preliquidación con factura y pago saldado en 3 de 5
        const pr = await req('POST', '/preliquidations', adminToken, {
          warehouseId: mainWarehouseId,
          containerId: cr.data.id,
          storageUsd: 150 + i * 25,
          extraStorageUsd: i % 2 === 0 ? 60 : 0,
          servicesUsd: 185 + i * 20,
          bolipuertosUsd: 95,
          discountUsd: i === 2 ? 40 : 0,
        });
        if (pr.ok && pr.data?.id) {
          stats.extraPreliquidations++;
          if (i < 3) {
            const st = await req('POST', `/preliquidations/${pr.data.id}/settle`, adminToken, {
              paymentReference: invoiceBanks[i],
            });
            if (st.ok) stats.settledWithInvoice++;
          }
        }
      }
    }
  }

  // 4. Más Hojas de Servicios con descripciones variadas + Actas de Precintaje
  const extraServices = [
    { name: 'Inspección fitosanitaria INSAI y toma de muestra', type: 'THIRD_PARTY', prov: 'Servicios Fitosanitarios Carabobo', price: 165 },
    { name: 'Pesaje certificado en romana industrial (40T)', type: 'OWN', prov: 'Báscula FNP Puerto Cabello', price: 65 },
    { name: 'Fumigación preventiva y emisión de certificado', type: 'THIRD_PARTY', prov: 'Fumigaciones Portuarias S.A.', price: 190 },
    { name: 'Lavado y desinfección interna de contenedor', type: 'OWN', prov: 'Mantenimiento FNP', price: 75 },
    { name: 'Re-estiba y paletizado de carga suelta', type: 'THIRD_PARTY', prov: 'Cuadrilla Estiba Central C.A.', price: 260 },
  ];

  for (let i = 0; i < newAgentContainers.length; i++) {
    const c = newAgentContainers[i];
    const s = extraServices[i % extraServices.length];
    const sr = await req('POST', '/yard-services/sheets', patioToken, {
      warehouseId: mainWarehouseId,
      containerId: c.id,
      serviceName: s.name,
      providerType: s.type,
      providerName: s.prov,
      quantity: 1,
      unitPriceUsd: s.price,
    });
    if (sr.ok && sr.data?.id) {
      stats.extraServiceSheets++;
      await req('PATCH', `/yard-services/sheets/${sr.data.id}/sign`, patioToken, { signatureRole: 'SENIAT' });
      await req('PATCH', `/yard-services/sheets/${sr.data.id}/sign`, patioToken, { signatureRole: 'CUSTOMS_AGENT' });
      if (i % 2 === 0) {
        await req('PATCH', `/yard-services/sheets/${sr.data.id}/sign`, patioToken, { signatureRole: 'YARD_SUPERVISOR' });
      }
    }

    const sa = await req('POST', '/yard-services/sealing-acts', patioToken, {
      warehouseId: mainWarehouseId,
      containerId: c.id,
      previousSealCode: c.seal,
      newSealCode: `PREC-INSAI-${RUN}-${String(i + 1).padStart(2, '0')}`,
      reason: 'Precintaje posterior a inspección conjunta SENIAT / INSAI.',
    });
    if (sa.ok) stats.extraSealingActs++;
  }

  // 5. Más Tarifas oficiales variadas
  const moreTariffs = [
    { code: `ROMANA_${RUN}`, name: 'Pesaje en romana certificada', priceUsd: 65 },
    { code: `FUMIG_${RUN}`, name: 'Fumigación y certificación fitosanitaria', priceUsd: 190 },
    { code: `LAVADO_${RUN}`, name: 'Lavado y desinfección de contenedor', priceUsd: 75 },
    { code: `ESTIBA_${RUN}`, name: 'Re-estiba y paletizado por cuadrilla', priceUsd: 260 },
  ];
  for (const t of moreTariffs) {
    const tr = await req('POST', '/preliquidations/tariffs', adminToken, {
      warehouseId: mainWarehouseId,
      code: t.code,
      name: t.name,
      priceUsd: t.priceUsd,
    });
    if (tr.ok) stats.extraTariffs++;
  }

  // 6. Más Usuarios de distintos roles
  const moreUsers = [
    { email: `agente.aduanal.${RUN}@aduanasve.com`, fullName: 'Sofía Blanco', role: 'CUSTOMS_AGENT', warehouseId: null },
    { email: `gerencia.puerto.${RUN}@fnp.local`, fullName: 'Alejandro Paredes', role: 'MANAGEMENT', warehouseId: mainWarehouseId },
    { email: `directiva.ops.${RUN}@fnp.local`, fullName: 'Patricia Navarro', role: 'EXECUTIVE', warehouseId: null },
  ];
  for (const u of moreUsers) {
    const ur = await req('POST', '/auth/users', adminToken, { ...u, password: 'Password123!' });
    if (ur.ok) stats.extraUsers++;
  }

  console.log('\n=== RESUMEN VARIEDAD & FACTURAS ===');
  console.log(JSON.stringify(stats, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
