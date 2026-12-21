import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { HttpProblemException, PROBLEM_TYPES } from '@core/errors';
import { INFRASTRUCTURE_ERROR_MESSAGES } from '@core/errors/contracts/infrastructure/infrastructure-error-messages';

const IDEMPOTENCY_KEY_HEADER = 'idempotency-key';
const UUID_V7_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class IdempotencyKeyGuard implements CanActivate {
  public canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const idempotencyKey = request.headers[IDEMPOTENCY_KEY_HEADER];

    if (
      !idempotencyKey ||
      typeof idempotencyKey !== 'string' ||
      !UUID_V7_REGEX.test(idempotencyKey)
    ) {
      throw new HttpProblemException(
        PROBLEM_TYPES.BAD_REQUEST,
        INFRASTRUCTURE_ERROR_MESSAGES.INVALID_IDEMPOTENCY_KEY,
      );
    }

    (request as unknown as Record<string, unknown>).idempotencyKey = idempotencyKey;
    return true;
  }
}
