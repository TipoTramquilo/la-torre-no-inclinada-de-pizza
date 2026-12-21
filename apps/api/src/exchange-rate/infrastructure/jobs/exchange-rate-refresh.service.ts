import { Inject, Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { AppLogger } from '@core/infrastructure/logger/app-logger';
import { EXCHANGE_RATE_TOKENS } from '../../application/dependency-tokens/exchange-rate.tokens';
import type { IExchangeRateProvider } from '../../application/ports/i-exchange-rate-provider.interface';

@Injectable()
export class ExchangeRateRefreshService {
  private readonly logger = new AppLogger('ExchangeRateRefresh');

  public constructor(
    @Inject(EXCHANGE_RATE_TOKENS.PROVIDER)
    private readonly provider: IExchangeRateProvider,
  ) {}

  /** Refresco diario de tasa oficial BCV a las 08:05 hora Caracas (RF-26). */
  @Cron('5 8 * * *', { timeZone: 'America/Caracas' })
  public async refreshDailyRate(): Promise<void> {
    const result = await this.provider.getCurrent();
    if (result.isLeft()) {
      this.logger.warn(`No se pudo refrescar la tasa BCV: ${result.getLeft().message}`);
      return;
    }
    const { rate, date } = result.getRight();
    this.logger.log(`Tasa oficial BCV vigente: ${rate} VES/USD (${date})`);
  }
}
