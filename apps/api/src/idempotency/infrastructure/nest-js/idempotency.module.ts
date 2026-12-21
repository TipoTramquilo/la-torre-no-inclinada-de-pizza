import { Global, Module } from '@nestjs/common';
import { IDEMPOTENCY_TOKENS } from '../dependency-tokens/idempotency.tokens';
import { PostgresIdempotencyRepository } from '../postgres/idempotency.repository.postgres';
import { IdempotencyKeyGuard } from './idempotency-key.guard';
import { IdempotencyInterceptor } from './idempotency.interceptor';

@Global()
@Module({
  providers: [
    PostgresIdempotencyRepository,
    {
      provide: IDEMPOTENCY_TOKENS.REPOSITORY,
      useExisting: PostgresIdempotencyRepository,
    },
    IdempotencyKeyGuard,
    IdempotencyInterceptor,
  ],
  exports: [
    IDEMPOTENCY_TOKENS.REPOSITORY,
    IdempotencyKeyGuard,
    IdempotencyInterceptor,
  ],
})
export class IdempotencyModule {}
