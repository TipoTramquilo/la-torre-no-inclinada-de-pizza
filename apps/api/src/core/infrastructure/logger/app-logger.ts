import type { ILogger } from '../../application/aspects/log/logger.interface';
import { buildLogRecord, formatPlainLine, type LogLevel } from './log-serializer';

export interface AppLoggerOptions {
  /**
   * Incluye `actor` en los logs cuando hay una request autenticada.
   * Solo lo activan los logs de aplicación: en infraestructura duplicaría
   * datos de la request en cada operación de cache/base de datos.
   */
  actor?: boolean;
}

/**
 * Único logger del sistema.
 *
 * - Fuera de producción escribe texto plano con colores y un encabezado común
 * - En producción escribe JSON Lines con el registro canónico
 * - `context` identifica el componente emisor (Repository, HttpFilter)
 * - `child()` devuelve la misma implementación atada a otro contexto
 */
export class AppLogger implements ILogger {
  private readonly context?: string;
  private readonly actor: boolean;

  public constructor(context?: string, options: AppLoggerOptions = {}) {
    this.context = context;
    this.actor = options.actor ?? false;
  }

  /** Texto plano en todo lo que no sea producción */
  private get isPlainText(): boolean {
    return process.env.NODE_ENV !== 'production';
  }

  private emit(
    level: LogLevel,
    message: string,
    meta?: Record<string, unknown>,
    error?: unknown,
  ): void {
    if (this.isPlainText) {
      const line = formatPlainLine({
        level,
        message,
        context: this.context,
        meta,
        error,
      });

      if (level === 'WARN') {
        // oxlint-disable-next-line no-console
        console.warn(line);
      } else if (level === 'ERROR') {
        // oxlint-disable-next-line no-console
        console.error(line);
      } else {
        // oxlint-disable-next-line no-console
        console.log(line);
      }
      return;
    }

    const record = JSON.stringify(
      buildLogRecord({
        level,
        message,
        context: this.context,
        meta,
        error,
        includeActor: this.actor,
      }),
    );

    if (level === 'WARN') {
      // oxlint-disable-next-line no-console
      console.warn(record);
    } else if (level === 'ERROR') {
      // oxlint-disable-next-line no-console
      console.error(record);
    } else {
      // oxlint-disable-next-line no-console
      console.log(record);
    }
  }

  public log(message: string, meta?: Record<string, unknown>): void {
    this.emit('INFO', message, meta);
  }

  public warn(message: string, meta?: Record<string, unknown>): void {
    this.emit('WARN', message, meta);
  }

  public error(message: string, error?: unknown, meta?: Record<string, unknown>): void {
    this.emit('ERROR', message, meta, error);
  }

  public debug(message: string, meta?: Record<string, unknown>): void {
    this.emit('DEBUG', message, meta);
  }

  public child(context: string): ILogger {
    return new AppLogger(context, { actor: this.actor });
  }
}
