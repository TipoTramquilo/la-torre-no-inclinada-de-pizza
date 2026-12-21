# Lenguaje Ubicuo (Ubiquitous Language) — AGD

Regla de dominio: **negocio, base de datos, código (`apps/api`, `apps/web`, `packages/contracts`), OpenAPI y UI deben usar exactamente los mismos términos.** Prohibido inventar sinónimos genéricos (`Order`, `Invoice`, `Shipment`, `Ticket`) cuando existe un término oficial del negocio aduanero/AGD.

Fuente oficial: [BYT-PRY-F02_Declaracion_alcance_AGD_v0.1.docx.pdf](../../BYT-PRY-F02_Declaracion_alcance_AGD_v0.1.docx.pdf) y [diagrama2.bpmn](../../diagrama2.bpmn).

## 1. Glosario canónico del dominio

| Término de negocio (UI / Docs) | Identificador en código / BD | Definición exacta | Qué NO llamarlo |
| :--- | :--- | :--- | :--- |
| **Almacén / Sede (AGD)** | `Warehouse` / `warehouse_id` | Almacén General de Depósito donde opera el sistema (diseño multi-almacén, RNF-07). | `Store`, `Branch`, `Site` |
| **Expediente** | `Expediente` / `expedientes` | Caso correlativo automático abierto al recibir carta + BL del agente aduanal (RF-01). | `Order`, `Case`, `Ticket`, `Job` |
| **Solicitud Consolidada** | `ConsolidatedRequest` | Listado de contenedores agrupados por buque, viaje y naviera entregado al SENIAT, con número de trámite/correlativo sellado (RF-02, RF-03). | `Batch`, `ManifestOrder` |
| **Bill of Lading (MBL / HBL)** | `MasterBl` (`master_bl`) / `HouseBl` (`house_bl`) | Documento de embarque. En carga consolidada, 1 Master BL agrupa múltiples House BL y consignatarios (RF-05). | `Waybill`, `DocumentCode` |
| **Agente Aduanal** | `CustomsAgent` (`CUSTOMS_AGENT`) | Representante que gestiona el expediente y consulta estatus/cargos en el portal. | `Broker`, `Client` (cuando se confunde con consignatario) |
| **Consignatario** | `Consignee` | Dueño real de la mercancía (puede haber varios en un contenedor consolidado). | `Customer` genérico sin distinguir de agente |
| **Contenedor** | `Container` | Unidad física identificada por **siglas** (`siglas`, ej. `MSKU1234567`) y **precinto** (`seal_code`). | `Box`, `Unit`, `Item` |
| **Modalidad de ingreso** | `EntryModality`: `VESSEL_SIDE` \| `AGD_TRANSFER` | **Costado de Buque** (retiro directo en Bolipuertos al atracar) o **Transferencia** (traslado desde otro AGD). | `ImportType`, `SourceType` |
| **Tipo de carga** | `CargoType`: `FULL` \| `CONSOLIDATED` | **Full** (1 consignatario) o **Consolidada** (múltiples HBL/consignatarios en 1 MBL). | `LCL`/`FCL` sin alinear con UI |
| **Estatus del contenedor** | `ContainerStatus`: `ON_VESSEL` \| `AT_PORT` \| `IN_HAULAGE` \| `IN_YARD` \| `IN_INSPECTION` \| `RELEASED` \| `WITHDRAWN` \| `LEGAL_ABANDONMENT` | Ciclo de vida oficial visible en el portal (RF-06) + **Abandono Legal** (>35 días sin nacionalizar, RF-13). | Estados inventados ad-hoc |
| **Discrepancia de precinto / siglas** | `ReceiptDiscrepancy` | Incidencia generada al ingresar cuando siglas o precinto físico no coinciden con el BL (RF-09). | `ErrorLog`, `Warning` |
| **Acta de Recepción** | `ReceiptAct` | Documento imprimible oficial del AGD confirmando el ingreso del contenedor (RF-10). Distinta del Acta de Bolipuertos. | `DeliveryNote`, `CheckInPdf` |
| **Relocalización (SIDUNEA)** | `SiduneaRelocation` | Registro en SIDUNEA cambiando ubicación de Bolipuertos al AGD; habilita reconocimiento y liberación (RF-11). | `Transfer`, `Reassignment` |
| **Días libres / Mora** | `FreeDays` (21d) / `ExtraStorageDays` | Hasta 21 días libres en patio; al superar 21 días dispara alerta y almacenaje diario adicional (RF-12). | `LateFee` |
| **Abandono Legal** | `LEGAL_ABANDONMENT` | Estatus automático al superar 35 días en patio sin nacionalización; detiene cargos adicionales (RF-13). | `Expired`, `Canceled` |
| **Acarreo** | `Haulage` | Traslado físico del contenedor en **gandola** (`truck`) con **chofer** propio o tercero, con 4 hitos: salida, carga, regreso y entrada a patio (RF-16, RF-17). | `Delivery`, `Trip`, `Shipping` |
| **Semáforo Aduanero** | `CustomsChannel`: `GREEN` \| `YELLOW` \| `RED` | Canal asignado por SENIAT/SIDUNEA: Verde va a preliquidación; Amarillo/Rojo habilitan posicionamiento (RF-20). | `RiskLevel`, `InspectionFlag` |
| **Posicionamiento** | `Positioning` | Cruce de lista diaria SENIAT (Excel/PDF) contra contenedores en patio para lista de trabajo del día siguiente (RF-21). | `Scheduling`, `Queue` |
| **Hoja de Servicios (ISO 9001)** | `ServiceSheet` | Registro digital e imprimible oficial de servicios privados/de patio (propios/terceros) vinculados al catálogo (`catalog_service_id`) con **3 firmas físicas**: SENIAT, agente aduanal y encargado de patio (RF-22, RF-23, RF-24). | `WorkOrder`, `ServiceLog` |
| **Acta de Precintaje** | `SealingAct` | Documento emitido al abrir y volver a cerrar un contenedor en reconocimiento con el nuevo precinto (RF-25). | `SealReport` |
| **Tarifario** | `TariffSchedule` / `TariffRate` | Precios vigentes de servicios en **Bs** y **USD** (RF-26). | `PriceList` |
| **Preliquidación** | `Preliquidation` | Cálculo de cargos acumulados (almacenaje, días extra, servicios, gastos Bolipuertos, descuentos) previos al retiro (RF-07, RF-26). **No es una factura fiscal.** | `Invoice`, `Bill`, `FiscalReceipt` |
| **Planilla 84** | `Planilla84` | Liquidación oficial de impuestos aduaneros emitida por el SENIAT, requisito para el Pase de Salida (RF-14). | `TaxForm` |
| **Pase de Salida** | `ExitPass` | Documento interno del AGD emitido tras Planilla 84 + Pase SIDUNEA + pago saldado (RF-14, RF-15). | `GatePass`, `ReleaseNote` |
| **Ingresos / Egresos Proyectados** | `ProjectedRevenue` / `ProjectedExpense` | Montos estimados a percibir o pagar por servicios prestados y costos operativos (no contables reales — RF-26). | `AccountingRevenue`, `Ledger` |

## 2. Reglas de aplicación en código

1. **Un concepto = un nombre en todas las capas:** Si en el negocio es `Preliquidation`, el módulo, command (`GeneratePreliquidationCommand`), tabla (`preliquidations`), `resourceType` (`'Preliquidation'`), ruta (`/api/preliquidations`) y tipos del front usan ese mismo nombre.
2. **Prohibido mezclar sinónimos fiscales/contables:** Nunca usar `Invoice`, `FacturaFiscal` o `Accounting` para conceptos internos del sistema; la facturación fiscal y la contabilidad están explícitamente fuera de alcance.
3. **Evolución del glosario:** Cuando el cliente confirme nuevas definiciones (Anexo B: D03–D08), actualizar primero este glosario antes de renombrar código o tablas.
4. **Términos incorporados en completitud RF:** `HaulageOrigin` (`BOLIPUERTOS` | `OTHER_AGD`), `ContainerAccruedCharges` (cargos acumulados previo al retiro — RF-07), `YardServiceCatalog` (catálogo operativo propios/terceros — RF-22), `HaulageSettlement` (liquidación choferes propios por acarreo y corte semanal terceros — RF-19), `ProjectedBreakdown` (desglose por consignatario, agente aduanal y servicio — RF-26).
