import { ConfigModule } from '@nestjs/config';
import { envSchema, workerEnvSchema } from './env.schema';

export type { Env, WorkerEnv } from './env.schema';

export const EnvironmentConfigModule = ConfigModule.forRoot({
  isGlobal: true,
  envFilePath: ['.env', '../../.env'],
  validationSchema: envSchema,
});

export const WorkerEnvironmentConfigModule = ConfigModule.forRoot({
  isGlobal: true,
  envFilePath: ['.env', '../../.env'],
  validationSchema: workerEnvSchema,
});

export async function loadEnvironment(): Promise<void> {
  await EnvironmentConfigModule;
}
