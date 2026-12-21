import { Controller, Get, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import type { HealthLiveResponse, VersionResponse } from '@almacen/contracts';
import { HealthCheckService } from '../health/health-check.service';
import versionData from '../../../version.json' with { type: 'json' };

/**
 * Endpoints base de sistema: liveness, readiness, diagnóstico y versión.
 */
@Controller()
export class CoreController {
  public constructor(
    private readonly config: ConfigService,
    private readonly healthCheck: HealthCheckService,
  ) {}

  @Get('health/live')
  public healthLive(): HealthLiveResponse {
    return this.healthCheck.checkSimple();
  }

  @Get('health/ready')
  public async healthReady(@Res() res: Response): Promise<Response> {
    const health = await this.healthCheck.checkReady();
    const hasFailure = health.postgres.status === 'unavailable';
    return res.status(hasFailure ? 503 : 200).json(health);
  }

  @Get('health/status')
  public async healthStatus(@Res() res: Response): Promise<Response> {
    const health = await this.healthCheck.checkStatus();
    const criticalFailure = health.postgres.status === 'unavailable';
    return res.status(criticalFailure ? 503 : 200).json(health);
  }

  @Get('version')
  public getVersion(): VersionResponse {
    const tag = this.config.get<string>('ALMACEN_TAG')?.trim() ?? '';
    const parts = tag.split('-');
    const deployed = parts.length >= 3;
    const uptimeSeconds = Math.floor(process.uptime());
    const days = Math.floor(uptimeSeconds / 86400);
    const hours = Math.floor((uptimeSeconds % 86400) / 3600);
    const minutes = Math.floor((uptimeSeconds % 3600) / 60);
    const seconds = uptimeSeconds % 60;
    const uptime =
      days > 0
        ? `${days}d ${hours}h`
        : hours > 0
          ? `${hours}h ${minutes}m`
          : minutes > 0
            ? `${minutes}m ${seconds}s`
            : `${seconds}s`;

    return {
      version: deployed ? tag : versionData.version,
      branch: deployed ? (parts.at(-2) ?? 'unknown') : 'unknown',
      environment: this.config.get<string>('NODE_ENV') ?? 'development',
      commit: versionData.commit,
      builtAt: versionData.builtAt,
      startedAt: new Date(Date.now() - uptimeSeconds * 1000).toISOString(),
      uptime,
    };
  }
}
