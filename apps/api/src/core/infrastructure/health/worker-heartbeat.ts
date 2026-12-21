/**
 * Latido del proceso del worker persistido en PostgreSQL (`worker_heartbeats`).
 * Sin Redis: el worker hace UPSERT periódico y `/api/health/status` verifica frescura.
 */
export const WORKER_HEARTBEAT_NAME = 'almacen-worker';

/** Intervalo de escritura del latido del worker (ms). */
export const WORKER_HEARTBEAT_INTERVAL_MS = 30_000;

/** Ventana máxima sin latido (4 ticks de 30s) antes de considerar caído al worker. */
export const WORKER_HEARTBEAT_TTL_SECONDS = 120;
