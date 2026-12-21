import { Global, Module } from '@nestjs/common';
import { ERROR_TOKENS } from '@core/errors';
import { APPLICATION_CORE_TOKENS } from '@core/application/dependency-tokens/core.tokens';
import { PostgresClient } from './postgres/client/postgres.client';
import { PostgresErrorMapper } from './postgres/errors/postgres-error.mapper';
import { PostgresAuditLogRepository } from './postgres/audit/audit-log.repository.postgres';

@Global()
@Module({
  providers: [
    PostgresClient,
    PostgresErrorMapper,
    {
      provide: ERROR_TOKENS.MAPPERS.POSTGRES,
      useExisting: PostgresErrorMapper,
    },
    PostgresAuditLogRepository,
    {
      provide: APPLICATION_CORE_TOKENS.AUDIT.REPOSITORY,
      useExisting: PostgresAuditLogRepository,
    },
  ],
  exports: [
    PostgresClient,
    PostgresErrorMapper,
    ERROR_TOKENS.MAPPERS.POSTGRES,
    PostgresAuditLogRepository,
    APPLICATION_CORE_TOKENS.AUDIT.REPOSITORY,
  ],
})
export class DatabaseModule {}
