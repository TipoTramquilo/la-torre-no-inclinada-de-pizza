# Reglas y Stack del Frontend (`apps/web`)

Frontend SPA para operación interna (Oficina, Patio, Administración, Gerencia, Directiva) y Portal del Agente Aduanal.

## 1. Stack oficial

| Capa | Tecnología | Por qué |
| :--- | :--- | :--- |
| **Framework + Build** | **React 19 + Vite + TypeScript estricto** | App privada operativa sin necesidad de SSR/SEO; build estático liviano servido por Nginx en producción con proxy `/api`. |
| **Estilos y UI** | **Tailwind CSS v4 + shadcn/ui** | Componentes accesibles y personalizables; soporte nativo para modo táctil (tablets) y tema oscuro/alto contraste para operación nocturna en patio (RNF-02). |
| **Routing** | **TanStack Router** (o React Router v7 SPA) | Rutas y parámetros de búsqueda tipados, guards por rol (RNF-03) y selector de almacén (RNF-07). |
| **Estado del servidor** | **TanStack Query** | Caché, reintentos ante red inestable en patio (RNF-02) e invalidación desde eventos en tiempo real (RNF-01). |
| **Tablas** | **TanStack Table** | Tablas densas (expedientes, contenedores 21/35d, acarreos, posicionamiento SENIAT, tarifario Bs/USD y preliquidaciones) con filtros, orden y paginación. |
| **Formularios y validación** | **React Hook Form + Zod** | Validación en cliente alineada con `packages/contracts` y mapeo automático de `invalid-params` (RFC 9457) a los campos del formulario. |
| **Cliente HTTP y contratos** | **Fetch tipado / `openapi-fetch`** + `packages/contracts` | Tipos derivados del OpenAPI del backend, parser único de `IProblemDetails` (RFC 9457) e inyección de `Idempotency-Key` en mutaciones críticas. |
| **Calidad y testing** | **Vitest + Testing Library + `oxlint` + `oxfmt`** | Mismo tooling compartido en el monorepo `pnpm`. |

## 2. Reglas de arquitectura del Frontend

1. **Estructura por feature (alineada al Lenguaje Ubicuo):**
   ```text
   apps/web/src/
   ├── app/             # Bootstrap, router, providers (QueryClient, Auth, Theme)
   ├── shared/          # Cliente HTTP (RFC 9457), UI base (shadcn), utilidades, hooks
   └── features/        # Mismos nombres del dominio AGD
       ├── auth/
       ├── expedientes/
       ├── containers/
       ├── haulages/
       ├── customs-channel/
       ├── yard-services/
       ├── billing-projection/
       └── warehouses/
   ```
2. **Manejo uniforme de errores (RFC 9457):**
   - Ningún componente parsea respuestas de error a mano. El cliente HTTP en `shared/` traduce siempre `application/problem+json` a un objeto tipado `ApiProblemError` (`type`, `status`, `detail`, `invalidParams`).
   - En `422`, los `invalid-params` se inyectan directo en `React Hook Form` (`setError`).
   - En `401`, redirige a login limpiando sesión.
   - En `5xx`, muestra mensaje amigable genérico sin exponer detalles técnicos.
3. **CQRS reflejado en el cliente:**
   - Lecturas (`GET`) siempre vía `useQuery` (TanStack Query).
   - Escrituras (`POST`/`PUT`/`PATCH`/`DELETE`) siempre vía `useMutation`, invalidando únicamente las query keys afectadas y enviando `Idempotency-Key` en operaciones críticas de patio/pagos/preliquidaciones.
4. **Requisitos transversales obligatorios:**
   - **Tablets y operación nocturna (RNF-02):** controles táctiles amplios (mín. 44×44px) en vistas de patio y soporte de tema oscuro.
<<<<<<< Updated upstream
   - **Tiempo real (RNF-01):** suscripción SSE (`use-realtime-sync.ts`) que invalida queries de TanStack Query al recibir eventos de patio/oficina (incluyendo `YardServiceCatalog` y `ServiceSheet`).
   - **Catálogo gestionable de servicios privados (RF-22):** el formulario de registro en `YardServicesView` carga opciones activas dinámicamente desde `/api/yard-services/catalog` (sin listas hardcodeadas ni entrada libre ambigua) y se administra desde el panel dedicado `PrivateServicesCatalogView` (visible para roles administrativos/gerenciales).
   - **Panel General operativo:** muestra indicadores clave (`KpiStrip`) y la lista de posicionamientos SENIAT programados para el día en curso (`TodayPositioningsPanel`, filtrada por fecha local `scheduledFor` y almacén seleccionado, con despliegue en línea de la lista de trabajo).
=======
   - **Tiempo real (RNF-01):** suscripción SSE (o refetch coordinado) que invalida queries de TanStack Query al recibir eventos de patio/oficina. El stream `GET /api/events/stream` exige un ticket efímero de un solo uso obtenido vía `POST /api/auth/sse-ticket` con Bearer (nunca el token de sesión en la URL).
>>>>>>> Stashed changes
   - **Perfiles por rol (RNF-03):** navegación y acciones condicionales según rol (`CUSTOMS_AGENT`, `YARD_STAFF`, `OPERATIONS`, `ADMINISTRATION`, `MANAGEMENT`, `EXECUTIVE`), recordando que la seguridad real siempre la impone el backend.
   - **Impresión (RNF-04):** descarga/apertura directa de PDFs oficiales generados por `apps/api` (Acta de Recepción, Hoja de Servicios ISO 9001 con 3 firmas, Acta de Precintaje, Pase de Salida, Preliquidación).
   - **Lenguaje Ubicuo:** usar exactamente los términos de [ubiquitous-language.md](ubiquitous-language.md) en etiquetas, rutas y componentes (nunca "Factura" para una Preliquidación ni "Ingresos contables" para proyecciones).
5. **Selector de archivos (`useFilePicker`):**
   - Prohibido usar `<label><input type="file" className="sr-only" /></label>` dentro de tablas o modales.
   - Usar siempre el hook genérico `useFilePicker<TContext>()` (`apps/web/src/shared/ui/use-file-picker.tsx`) conectado a un `<button type="button">` real (`picker.open(...)` + `{picker.input}`).
6. **Despliegue (Docker):**
   - `Dockerfile.web` multi-stage: compila con `pnpm --filter web build` y sirve los estáticos con `nginx:alpine` (usuario no-root + proxy `/api` → `app:3000`).
