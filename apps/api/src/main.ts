import fs from 'node:fs';
import path from 'node:path';
import helmet from 'helmet';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import type { NestNodeApplication } from '@nestjs/platform-node';
import { NodeRouteAdapter } from '@core/infrastructure/http/node-route-adapter';
import { ProblemDetailsMapper } from '@core/errors/mappers/rfc-9457-problem-details.mapper';
import {
  registerHttpFallback,
  registerMethodNotAllowed,
} from '@core/infrastructure/http/http-fallback';
import { initializeExecutionContext } from '@core/infrastructure/context/execution-context';
import { AppLogger } from '@core/infrastructure/logger/app-logger';
import { AllExceptionsFilter } from '@core/infrastructure/filters/all-exceptions.filter';
import { ResultInterceptor } from '@core/infrastructure/interceptors/result.interceptor';
import { AppModule } from './app.module';
import { AppEnvironment } from './config/env.enums';
import { loadEnvironment } from './config/env.config';
import versionData from './version.json' with { type: 'json' };

async function mountSwaggerIfEnabled(app: NestNodeApplication, enabled: boolean): Promise<void> {
  if (!enabled) return;

  const mergedPath = path.resolve(process.cwd(), 'api', 'openapi-merged.yaml');
  if (!fs.existsSync(mergedPath)) return;

  const [{ SwaggerModule }, yaml] = await Promise.all([import('@nestjs/swagger'), import('yaml')]);
  const document = yaml.parse(fs.readFileSync(mergedPath, 'utf8'));
  SwaggerModule.setup('api/docs', app, document);
}

async function bootstrap(): Promise<void> {
  initializeExecutionContext();
  await loadEnvironment();

  const app = await NestFactory.create<NestNodeApplication>(AppModule, new NodeRouteAdapter());
  app.useBodyParser('json', { limit: '25mb' });

  const configService = app.get(ConfigService);
  const port = configService.get<number>('PORT') ?? 3000;
  const env = configService.get<AppEnvironment>('NODE_ENV') ?? AppEnvironment.DEVELOPMENT;
  const swaggerEnabled = configService.get<boolean>('SWAGGER_ENABLED') ?? false;

  app.useLogger(env === AppEnvironment.DEVELOPMENT ? ['error', 'warn', 'debug', 'log'] : []);

  app.enableCors({
    origin: true,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    credentials: true,
    exposedHeaders: ['Location', 'Retry-After'],
  });

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.setGlobalPrefix('api');

  if (env === AppEnvironment.DEVELOPMENT) {
    await mountSwaggerIfEnabled(app, swaggerEnabled);
    printBanner(port, env);
  }

  app.enableShutdownHooks();

  registerMethodNotAllowed(app, app.get(ProblemDetailsMapper));

  await app.init();
  registerHttpFallback(app, app.get(ProblemDetailsMapper));
  await app.listen(port);
}

function printBanner(port: number, env: AppEnvironment): void {
  const reset = '\x1b[0m';
  const green = '\x1b[32m';
  const yellow = '\x1b[33m';
  const cyan = '\x1b[36m';
  const magenta = '\x1b[35m';
  const gray = '\x1b[90m';
  const bold = '\x1b[1m';

  const timestamp = new Date().toLocaleString('en-US', {
    month: '2-digit',
    day: '2-digit',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });

  const pid = String(process.pid);
  const header = `${green}[ALMACEN]${reset} ${green}${pid}${reset}${green}  -${reset} ${timestamp}     ${green}LOG ${reset}${yellow}[Bootstrap]${reset}`;
  const line = `${green}================================================================${reset}`;

  const LABEL_W = 22;
  const formatRow = (label: string, value: string, valueColor: string): string =>
    `${bold}${label.padEnd(LABEL_W)}${reset} ${valueColor}${value}${reset}`;

  const rows = [
    formatRow('App running on port', String(port), yellow),
    formatRow('Environment', env.toUpperCase(), green),
    formatRow('Global prefix', '/api', magenta),
    formatRow('Version', versionData.version, cyan),
    formatRow('Exception Filter', AllExceptionsFilter.name, gray),
    formatRow('Response Interceptor', ResultInterceptor.name, gray),
  ];

  // oxlint-disable-next-line no-console
  console.log();
  // oxlint-disable-next-line no-console
  console.log(`${header} ${line}`);
  for (const row of rows) {
    // oxlint-disable-next-line no-console
    console.log(`${header} ${row}`);
  }
  // oxlint-disable-next-line no-console
  console.log(`${header} ${line}`);
  // oxlint-disable-next-line no-console
  console.log();
}

void (async () => {
  try {
    await bootstrap();
  } catch (error) {
    const logger = new AppLogger('Bootstrap');
    logger.error('Bootstrap failed', error as Error, {
      operation: 'AppBootstrap',
      status: 'failure',
    });
    process.exit(1);
  }
})();
