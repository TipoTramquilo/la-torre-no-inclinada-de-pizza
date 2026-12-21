/**
 * Inspired by quizzy-backend project
 * https://github.com/Franku03/quizzy-backend
 */

import type { OnModuleInit } from '@nestjs/common';
import { Injectable, Logger, Inject, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ModuleRef } from '@nestjs/core';
import { AppEnvironment } from '../../../config/env.enums';
import { CommandBus } from './buses/command-bus';
import { QueryBus } from './buses/query-bus';
import { CommandRegistry } from './registries/command.registry';
import { QueryRegistry } from './registries/query.registry';
import type { ICommandHandler } from '../../application/cqrs/command-handler.interface';
import type { IQueryHandler } from '../../application/cqrs/query-handler.interface';
import type { ICommand } from '../../application/cqrs/command.interface';
import type { IQuery } from '../../application/cqrs/query.interface';
import { formatTimestamp } from '../logger/format-timestamp';
import { RequestContext } from '../context/request-context';
import { LOG_METADATA } from '../../application/aspects/log/log.decorator';
import type { ILogger } from '../../application/aspects/log/logger.interface';
import { APPLICATION_CORE_TOKENS } from '../../application/dependency-tokens/core.tokens';
import { Either } from '../../types';
import { ErrorData, ErrorLayer } from '../../errors';
import { ErrorLogSanitizer } from '../logger/error-log-sanitizer';
import {
  AUTHORIZE_METADATA,
  withAuthorization,
} from '../../application/aspects/auth/authorize.decorator';
import type { IAuthorizer } from '../../application/aspects/auth/authorizer.interface';
import {
  AUDIT_METADATA,
  withAudit,
  type AuditOptions,
} from '../../application/aspects/audit/audit.decorator';
import type { IAuditLogRepository } from '../../application/aspects/audit/audit-log.repository.port';
import type { IIdGenerator } from '../../application/ports/i-id-generator.interface';
import { RealtimeEventsService } from '../realtime/realtime-events.service';

@Injectable()
export class CqrsBootstrapService implements OnModuleInit {
  private lastLogTime = Date.now();
  private readonly bootstrapLogger = new Logger(CqrsBootstrapService.name);

  constructor(
    private readonly moduleRef: ModuleRef,
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
    private readonly config: ConfigService,
    @Inject(APPLICATION_CORE_TOKENS.UTILS.LOGGER)
    private readonly appLogger: ILogger,
    @Inject(APPLICATION_CORE_TOKENS.UTILS.ID_GENERATOR)
    private readonly idGenerator: IIdGenerator<string>,
    @Optional()
    @Inject(APPLICATION_CORE_TOKENS.AUDIT.REPOSITORY)
    private readonly auditRepository?: IAuditLogRepository,
    @Optional()
    private readonly realtimeEvents?: RealtimeEventsService,
  ) {}

  public onModuleInit(): void {
    this.bootstrapCommands();
    this.bootstrapQueries();
  }

  /**
   * Orden fijo de envoltura (de adentro hacia afuera):
   *   1. @Audit(...)     -> más interno: audita solo si pasa autorización
   *   2. @Authorize(...) -> intermedio: corta con 403/404 antes de negocio y auditoría
   *   3. @Log()          -> más externo: mide tiempo total y registra cualquier resultado
   */
  private wrapHandler(handlerInstance: unknown, handlerClass: { name: string }): unknown {
    let wrapped = handlerInstance;

    wrapped = this.withAuditIfNeeded(wrapped, handlerClass);
    wrapped = this.withAuthorizationIfNeeded(wrapped, handlerClass);

    if (Reflect.getMetadata(LOG_METADATA, handlerClass)) {
      wrapped = this.withLogging(wrapped, handlerClass.name);
    }

    return wrapped;
  }

  private bootstrapCommands(): void {
    const registrations = CommandRegistry.getRegistrations();
    for (const { command, handler } of registrations) {
      try {
        const handlerInstance = this.moduleRef.get(handler, { strict: false });
        if (handlerInstance) {
          const wrapped = this.wrapHandler(handlerInstance, handler);
          this.commandBus.register(command, wrapped as ICommandHandler<ICommand, unknown>);
          this.prettyLog('COMMAND', command.name, handler.name);
        }
      } catch (error) {
        this.prettyError('COMMAND', command.name, error);
      }
    }
  }

  private bootstrapQueries(): void {
    const registrations = QueryRegistry.getRegistrations();
    for (const { query, handler } of registrations) {
      try {
        const handlerInstance = this.moduleRef.get(handler, { strict: false });
        if (handlerInstance) {
          const wrapped = this.wrapHandler(handlerInstance, handler);
          this.queryBus.register(query, wrapped as IQueryHandler<IQuery, unknown>);
          this.prettyLog('QUERY', query.name, handler.name);
        }
      } catch (error) {
        this.prettyError('QUERY', query.name, error);
      }
    }
  }

  private prettyLog(type: 'COMMAND' | 'QUERY', name: string, handler: string): void {
    if (this.config.get<string>('NODE_ENV') !== AppEnvironment.DEVELOPMENT) return;

    const now = Date.now();
    const diff = now - this.lastLogTime;
    this.lastLogTime = now;

    const reset = '\x1b[0m';
    const bold = '\x1b[1m';
    const green = '\x1b[32m';
    const yellow = '\x1b[33m';
    const cyan = '\x1b[36m';
    const magenta = '\x1b[35m';
    const gray = '\x1b[90m';

    const timestamp = formatTimestamp();
    const isCommand = type === 'COMMAND';
    const typeTag = isCommand ? `${yellow}CMD${reset}` : `${cyan}QRY${reset}`;
    const nameColor = isCommand ? yellow : cyan;
    const padding = ' '.repeat(Math.max(0, 38 - name.length));
    const pid = String(process.pid);
    const header = `${green}[APP]${reset} ${green}${pid}${reset}${green}  -${reset} ${timestamp}     ${green}LOG${reset}`;

    // oxlint-disable-next-line no-console
    console.log(
      `${header} ${gray}●${reset} ` +
        `${bold}${typeTag}${reset} ` +
        `${nameColor}${name}${reset} ` +
        `${padding}${magenta}❯❯❯${reset} ` +
        `${magenta}${handler}${reset} ` +
        `${yellow}+${diff}ms${reset}`,
    );
  }

  private prettyError(type: string, name: string, error: unknown): void {
    this.bootstrapLogger.warn(`[${type}_ERR] Error en: ${name} ${error}`);
  }

  private withAuditIfNeeded(handlerInstance: unknown, handlerClass: { name: string }): unknown {
    const metadata = Reflect.getMetadata(AUDIT_METADATA, handlerClass) as AuditOptions | undefined;
    if (!metadata) {
      return handlerInstance;
    }

    if (!this.auditRepository) {
      throw new Error(
        `Handler ${handlerClass.name} usa @Audit(...) pero APPLICATION_CORE_TOKENS.AUDIT.REPOSITORY no está registrado`,
      );
    }

    return withAudit(
      handlerInstance as { execute: (...args: unknown[]) => Promise<unknown> },
      metadata,
      {
        repository: this.auditRepository,
        idGenerator: this.idGenerator,
        logger: this.appLogger,
        onSuccessEvent: (entry) => {
          this.realtimeEvents?.publish({
            resourceType: entry.resourceType,
            action: entry.action,
            resourceId: entry.resourceId,
            warehouseId: entry.warehouseId,
            occurredAt: entry.occurredAt.toISOString(),
          });
        },
      },
    );
  }

  private withAuthorizationIfNeeded(
    handlerInstance: unknown,
    handlerClass: { name: string },
  ): unknown {
    const metadata = Reflect.getMetadata(AUTHORIZE_METADATA, handlerClass) as
      | { Strategy: unknown }
      | undefined;

    if (!metadata?.Strategy) {
      return handlerInstance;
    }

    try {
      const strategyInstance = this.moduleRef.get(metadata.Strategy as Function, {
        strict: false,
      }) as IAuthorizer<unknown>;

      if (!strategyInstance) {
        const strategyName = (metadata.Strategy as { name: string }).name;
        throw new Error(`No se pudo resolver la estrategia ${strategyName}`);
      }

      return withAuthorization(handlerInstance, strategyInstance);
    } catch (error) {
      this.bootstrapLogger.error(
        `Error al configurar @Authorize en ${handlerClass.name}: ${error}`,
      );
      throw error;
    }
  }

  private withLogging(handlerInstance: unknown, handlerName: string): unknown {
    const handler = handlerInstance as Record<string, unknown>;
    const originalExecute = handler.execute as (...args: unknown[]) => Promise<unknown>;

    handler.execute = async (...args: unknown[]): Promise<unknown> => {
      const operationName = handlerName
        .replace('Handler', '')
        .replace('Query', '')
        .replace('Command', '');

      const startTime = Date.now();
      const startTiming = RequestContext.getDbTiming();

      const buildTimingMeta = (duration: number) => {
        const endTiming = RequestContext.getDbTiming();
        const dbWallMs = Math.min(
          duration,
          Math.round((endTiming.dbWallMs - startTiming.dbWallMs) * 10) / 10,
        );
        const dbSumMs = Math.round((endTiming.dbSumMs - startTiming.dbSumMs) * 10) / 10;
        const dbQueries = endTiming.dbQueries - startTiming.dbQueries;
        const appMs = Math.max(0, Math.round((duration - dbWallMs) * 10) / 10);
        return {
          duration_ms: duration,
          db_wall_ms: dbWallMs,
          db_sum_ms: dbSumMs,
          app_ms: appMs,
          db_queries: dbQueries,
        };
      };

      try {
        const result = await originalExecute.apply(handlerInstance, args);
        const duration = Date.now() - startTime;

        if (duration < 100 && Either.isEither(result) && result.isRight()) {
          return result;
        }

        if (Either.isEither(result)) {
          if (result.isLeft()) {
            const errorData = result.getLeft();
            const isInfraError =
              errorData instanceof ErrorData && errorData.layer === ErrorLayer.INFRASTRUCTURE;

            if (errorData instanceof ErrorData) {
              const sanitized = ErrorLogSanitizer.sanitize(errorData);
              const message = `Operation ${operationName} failed in ${duration}ms`;
              const meta = {
                operation: operationName,
                status: 'failed',
                ...buildTimingMeta(duration),
                error: sanitized,
              };

              if (isInfraError) {
                this.appLogger.error(message, errorData, meta);
              } else {
                this.appLogger.warn(message, meta);
              }
            }
          } else {
            this.appLogger.log(`${operationName} completed in ${duration}ms`, {
              operation: operationName,
              status: 'completed',
              ...buildTimingMeta(duration),
            });
          }
        }

        return result;
      } catch (error) {
        const duration = Date.now() - startTime;

        this.appLogger.error(`${operationName} failed in ${duration}ms`, error, {
          operation: operationName,
          status: 'failed',
          ...buildTimingMeta(duration),
        });

        throw error;
      }
    };

    return handlerInstance;
  }
}
