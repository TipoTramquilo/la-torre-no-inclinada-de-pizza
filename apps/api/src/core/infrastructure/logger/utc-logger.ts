import { ConsoleLogger, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { buildLogRecord } from './log-serializer';

/** Formatter usando en-US locale */
const systemFormatter = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
  day: '2-digit',
  month: '2-digit',
  hour12: true,
});

/** Logger que extiende ConsoleLogger con system timezone */
@Injectable()
export class UtcLogger extends ConsoleLogger {
  private configService?: ConfigService;

  setConfigService(configService: ConfigService): void {
    this.configService = configService;
  }

  private get isPlainText(): boolean {
    if (!this.configService) {
      // Fallback during bootstrap before ConfigService is available
      return process.env.NODE_ENV !== 'production';
    }
    const env = this.configService.get<string>('NODE_ENV');
    return env !== 'production';
  }

  protected override getTimestamp(): string {
    return systemFormatter.format(Date.now());
  }

  // Silenciar logs solo en produccion
  override log(message: string): void {
    if (this.isPlainText) {
      super.log(message);
    }
  }

  override debug(message: string): void {
    if (this.isPlainText) {
      super.debug(message);
    }
  }

  // warn y error se escriben en todos los entornos: si no, los fallos de arranque
  // salen sin rastro. Fuera de produccion van en texto plano; solo en produccion
  // salen como JSON Lines, igual que el resto de los logs de la app.
  override warn(message: string): void {
    if (this.isPlainText) {
      super.warn(message);
      return;
    }
    // oxlint-disable-next-line no-console
    console.warn(
      JSON.stringify(
        buildLogRecord({
          level: 'WARN',
          message,
          context: this.context,
        }),
      ),
    );
  }

  override error(message: string, trace?: string): void {
    if (this.isPlainText) {
      super.error(message, trace);
      return;
    }
    // Nest puede pasar el Error entero como mensaje: se saca su texto y su stack.
    const raw: unknown = message;
    const text = raw instanceof Error ? raw.message : message;
    const stack = raw instanceof Error ? raw.stack : trace;
    // oxlint-disable-next-line no-console
    console.error(
      JSON.stringify(
        buildLogRecord({
          level: 'ERROR',
          message: text,
          context: this.context,
          meta: stack ? { stack } : undefined,
        }),
      ),
    );
  }
}
