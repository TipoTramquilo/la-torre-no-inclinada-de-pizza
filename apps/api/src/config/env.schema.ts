import { z } from 'zod';
import { AppEnvironment } from './env.enums';

export const DOLARAPI_DEFAULT_URL = 'https://ve.dolarapi.com/v1/dolares/oficial';

const booleanFromEnv = z
  .union([z.boolean(), z.string()])
  .transform((val) => {
    if (typeof val === 'boolean') return val;
    return val.toLowerCase() === 'true' || val === '1';
  })
  .default(false);

const basePostgresSchema = z.object({
  NODE_ENV: z.enum(AppEnvironment).default(AppEnvironment.DEVELOPMENT),
  ALMACEN_TAG: z.string().optional().default(''),
  DATABASE_HOST: z.string().min(1).default('localhost'),
  DATABASE_PORT: z.coerce.number().int().positive().default(5432),
  DATABASE_USER: z.string().min(1).default('almacen_user'),
  DATABASE_PASSWORD: z.string().default(''),
  DATABASE_NAME: z.string().min(1).default('almacen_agd'),
  DOLARAPI_BASE_URL: z.url().default(DOLARAPI_DEFAULT_URL),
  DOLARAPI_TIMEOUT_MS: z.coerce.number().int().positive().default(5000),
  DOCUMENTS_STORAGE_PATH: z.string().min(1).default('./storage'),
});

export const envSchema = basePostgresSchema.extend({
  PORT: z.coerce.number().int().positive().default(3000),
  SWAGGER_ENABLED: booleanFromEnv,
  TRUST_PROXY: z.string().optional().default(''),
  APP_PUBLIC_URL: z.string().default('http://localhost:3000'),
  WEB_PUBLIC_URL: z.string().default('http://localhost:5173'),
  AGD_CORPORATE_DOMAINS: z.string().optional().default('agd.local'),
  OAUTH_STATE_SECRET: z.string().optional().default('dev-oauth-state-secret-change-me'),
  GOOGLE_CLIENT_ID: z.string().optional().default(''),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(''),
  MICROSOFT_CLIENT_ID: z.string().optional().default(''),
  MICROSOFT_CLIENT_SECRET: z.string().optional().default(''),
  MICROSOFT_TENANT_ID: z.string().optional().default('common'),
});

export const workerEnvSchema = basePostgresSchema;

export type Env = z.infer<typeof envSchema>;
export type WorkerEnv = z.infer<typeof workerEnvSchema>;
