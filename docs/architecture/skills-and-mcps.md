# Skills y Servidores MCP del Proyecto

Guía rápida de las **skills** de agente disponibles en este repositorio (`.agents/skills/`) y los **servidores MCP** configurados para desarrollo, diagnóstico y verificación.

---

## 1. Skills del repositorio (`.agents/skills/`)

| Skill | Ubicación | Para qué sirve | Cuándo usarla |
|---|---|---|---|
| **`impeccable`** | `.agents/skills/impeccable/SKILL.md` | Diseño, rediseño, auditoría UX, jerarquía visual, tipografía, color, accesibilidad, responsive y pulido de interfaces web (dashboards, formularios, tablas, estados vacíos). | Por defecto para cualquier tarea de diseño o mejora visual de UI en `apps/web`. No aplica para tareas solo de backend. |
| **`hallmark`** | `.agents/skills/hallmark/SKILL.md` | Sistema de diseño alternativo orientado a páginas y sitios con dirección visual propia (50 temas, tokens estrictos y reglas anti-genérico / *sloplint*). | **Solo bajo petición explícita** del usuario (nombrando `Hallmark` o `/hallmark`). No se activa automáticamente en peticiones generales de UI. |
| **`vercel-react-best-practices`** | `.agents/skills/react-best-practices/SKILL.md` | Guía de optimización de rendimiento en React (70 reglas priorizadas: *waterfalls*, *bundle size*, *code-splitting*, *re-renders*, *data fetching*). | Al escribir, revisar o refactorizar componentes React, hooks, *data fetching* o rendimiento de carga en `apps/web`. |
| **`react-patterns`** | `.agents/skills/react-patterns/SKILL.md` | Patrones idiomáticos de React 18/19: disciplina de hooks, `Suspense` + `ErrorBoundary`, formularios, manejo de estado y composición accesible. | Al crear o revisar componentes funcionales, hooks personalizados o árboles JSX/TSX. |

---

## 2. Servidores MCP configurados

| MCP | Alcance / Ubicación | Para qué sirve | Notas de uso |
|---|---|---|---|
| **`playwright`** | Workspace local (`D:\proy\.agents\plugins\playwright\mcp_config.json`) | Automatización de navegador real: navegar por la app, interactuar con formularios/botones, capturar *snapshots* de accesibilidad, revisar consola y peticiones de red. | Configurado con `--isolated` para evitar choques de perfil de Chrome entre sesiones. Útil para pruebas *smoke* y verificación visual en `apps/web` o despliegues en Vercel. |
| **`render`** | Workspace local (`D:\proy\.agents\plugins\render\mcp_config.json`) | Conexión directa al servidor MCP alojado por Render (`https://mcp.render.com/mcp`) para listar servicios, revisar estado de *deploys*, leer logs del backend (`duration_ms`, `db_wall_ms`, `db_sum_ms`, `app_ms`, `db_queries`) y consultar métricas. | Leer logs, servicios y deploys **no consume Free Tier**. **No subir** `mcp_config.json` a Git porque contiene la API key de Render. |
