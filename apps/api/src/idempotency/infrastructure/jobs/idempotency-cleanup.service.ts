import { Inject, Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { AppLogger } from '@core/infrastructure/logger/app-logger';
import type { IIdempotencyRepository } from '../ports/i-idempotency-repository.interface';
import { IDEMPOTENCY_TOKENS } from '../dependency-tokens/idempotency.tokens';

@Injectable()
export class IdempotencyCleanupService {
  private readonly logger = new AppLogger('IdempotencyCleanup');

  public constructor(
    @Inject(IDEMPOTENCY_TOKENS.REPOSITORY)
    private readonly repository: IIdempotencyRepository,
  ) {}

  @Cron('0 2 * * *', { timeZone: 'America/Caracas' })
  public async cleanupExpiredRecords(): Promise<void> {
    const startedAt = Date.now();
    const result = await this.repository.deleteExpired();

    if (result.isLeft()) {
      this.logger.warn(`Error al limpiar claves de idempotencia: ${result.getLeft().message}`);
      return;
    }

    this.logger.log(
      `Limpieza de idempotencia completada: ${result.getRight()} registros eliminados en ${Date.now() - startedAt}ms`,
    );
  }
}
