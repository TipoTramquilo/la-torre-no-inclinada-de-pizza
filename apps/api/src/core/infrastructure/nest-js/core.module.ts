/**
 * Inspired by quizzy-backend project
 * https://github.com/Franku03/quizzy-backend
 */

import type { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { Global, Module } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { CommandBus } from '../cqrs/buses/command-bus';
import { QueryBus } from '../cqrs/buses/query-bus';
import { CqrsBootstrapService } from '../cqrs/cqrs-bootstrap.service';
import { ResultInterceptor } from '../interceptors/result.interceptor';
import { AllExceptionsFilter } from '../filters/all-exceptions.filter';
import { ProblemDetailsMapper } from '../../errors/mappers/rfc-9457-problem-details.mapper';
import { CoreController } from './core.controller';
import { RealtimeEventsService } from '../realtime/realtime-events.service';
import { RealtimeEventsController } from '../realtime/realtime-events.controller';
import { APPLICATION_CORE_TOKENS } from '../../application/dependency-tokens/core.tokens';
import { UuidV7Generator } from '../adapters/id-generator/uuid-v7-generator';
import { AppLogger } from '../logger/app-logger';
import { UtcLogger } from '../logger/utc-logger';
import { RequestContextMiddleware } from '../context/request-context.middleware';
import { HealthCheckService } from '../health/health-check.service';

@Global()
@Module({
  controllers: [CoreController, RealtimeEventsController],
  providers: [
    CommandBus,
    QueryBus,
    CqrsBootstrapService,
    ProblemDetailsMapper,
    HealthCheckService,
    RealtimeEventsService,
    {
      provide: AppLogger,
      useFactory: (): AppLogger => new AppLogger(undefined, { actor: true }),
    },
    UtcLogger,
    {
      provide: APPLICATION_CORE_TOKENS.BUS.COMMAND,
      useExisting: CommandBus,
    },
    {
      provide: APPLICATION_CORE_TOKENS.BUS.QUERY,
      useExisting: QueryBus,
    },
    {
      provide: APPLICATION_CORE_TOKENS.UTILS.ID_GENERATOR,
      useClass: UuidV7Generator,
    },
    {
      provide: APPLICATION_CORE_TOKENS.UTILS.LOGGER,
      useExisting: AppLogger,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: ResultInterceptor,
    },
    {
      provide: APP_FILTER,
      useClass: AllExceptionsFilter,
    },
  ],
  exports: [
    CommandBus,
    QueryBus,
    HealthCheckService,
    ProblemDetailsMapper,
    RealtimeEventsService,
    APPLICATION_CORE_TOKENS.BUS.COMMAND,
    APPLICATION_CORE_TOKENS.BUS.QUERY,
    APPLICATION_CORE_TOKENS.UTILS.ID_GENERATOR,
    APPLICATION_CORE_TOKENS.UTILS.LOGGER,
  ],
})
export class CoreModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestContextMiddleware).forRoutes('{*path}');
  }
}
