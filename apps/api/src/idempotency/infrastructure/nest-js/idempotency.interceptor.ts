import { createHash } from 'node:crypto';
import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common';
import { Inject, Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { Observable } from 'rxjs';
import { from, of, throwError } from 'rxjs';
import { catchError, mergeMap } from 'rxjs/operators';
import { Either } from '@core/types';
import { ErrorData, ErrorLayer } from '@core/errors';
import { INFRASTRUCTURE_ERROR_MESSAGES } from '@core/errors/contracts/infrastructure/infrastructure-error-messages';
import { RequestContext } from '@core/infrastructure/context/request-context';
import type { IIdempotencyRepository } from '../ports/i-idempotency-repository.interface';
import { IDEMPOTENCY_TOKENS } from '../dependency-tokens/idempotency.tokens';

type AnyResponse = Either<ErrorData, unknown>;

@Injectable()
export class IdempotencyInterceptor implements NestInterceptor<AnyResponse, AnyResponse> {
  public constructor(
    @Inject(IDEMPOTENCY_TOKENS.REPOSITORY)
    private readonly repository: IIdempotencyRepository,
  ) {}

  public intercept(
    context: ExecutionContext,
    next: CallHandler<AnyResponse>,
  ): Observable<AnyResponse> {
    const request = context.switchToHttp().getRequest<Request>();
    const response = context.switchToHttp().getResponse<Response>();

    const idempotencyKey = (request as unknown as Record<string, unknown>).idempotencyKey as
      | string
      | undefined;

    if (!idempotencyKey) {
      return next.handle();
    }

    const actorScope = this.resolveActorScope(request);
    const requestHash = this.hashRequest(request);

    return from(this.repository.findByKey(idempotencyKey, actorScope)).pipe(
      mergeMap((lookupResult) => {
        if (lookupResult.isLeft()) {
          return of(lookupResult as AnyResponse);
        }

        const existing = lookupResult.getRight();

        if (existing?.status === 'IN_PROGRESS') {
          return throwError(() => this.requestInProgressError());
        }

        if (existing?.status === 'COMPLETED') {
          response.setHeader('Idempotency-Replay', 'true');
          const statusCode = existing.responseStatus ?? 200;
          if (statusCode >= 400) {
            return of(Either.left(this.replayedError(existing.responseBody)) as AnyResponse);
          }
          response.statusCode = statusCode;
          return of(Either.right(existing.responseBody) as AnyResponse);
        }

        return from(
          this.repository.createInProgress({
            idempotencyKey,
            actorScope,
            httpMethod: request.method,
            httpPath: request.path,
            requestHash,
          }),
        ).pipe(
          mergeMap((createResult) => {
            if (createResult.isLeft()) {
              if (createResult.getLeft().code === 'DUPLICATE_RESOURCE_CONSTRAINT') {
                return throwError(() => this.requestInProgressError());
              }
              return of(createResult as AnyResponse);
            }

            return next.handle().pipe(
              mergeMap(async (result) => {
                const statusCode = response.statusCode ?? (result.isRight() ? 201 : 400);
                try {
                  await this.persistOutcome(idempotencyKey, actorScope, result, statusCode);
                } catch {
                  // No tumbar la respuesta ya procesada
                }
                return result;
              }),
            );
          }),
          catchError((error) =>
            from(this.releaseKey(idempotencyKey, actorScope)).pipe(
              mergeMap(() => throwError(() => error)),
            ),
          ),
        );
      }),
    ) as Observable<AnyResponse>;
  }

  private async persistOutcome(
    idempotencyKey: string,
    actorScope: string,
    result: AnyResponse,
    httpStatusCode: number,
  ): Promise<void> {
    if (result.isRight()) {
      await this.repository.markCompleted({
        idempotencyKey,
        actorScope,
        responseStatus: httpStatusCode || 201,
        responseBody: result.getRight(),
      });
      return;
    }

    const statusCode = httpStatusCode || 500;
    if (statusCode >= 500) {
      await this.repository.deleteByKey(idempotencyKey, actorScope);
      return;
    }

    const errorData = result.getLeft();
    await this.repository.markCompleted({
      idempotencyKey,
      actorScope,
      responseStatus: statusCode,
      responseBody: {
        code: errorData.code,
        message: errorData.message,
      },
    });
  }

  private async releaseKey(idempotencyKey: string, actorScope: string): Promise<void> {
    try {
      await this.repository.deleteByKey(idempotencyKey, actorScope);
    } catch {
      // Silenciar errores de limpieza
    }
  }

  private resolveActorScope(request: Request): string {
    const actor = RequestContext.get()?.actor;
    const actorKey = actor ? `${actor.kind}:${actor.id}` : 'anonymous';
    return `${actorKey}:${request.method}:${request.path}`;
  }

  private hashRequest(request: Request): string {
    return createHash('sha256')
      .update(`${request.method}:${request.path}:${JSON.stringify(request.body ?? {})}`)
      .digest('hex');
  }

  private requestInProgressError(): ErrorData {
    return new ErrorData(
      'IDEMPOTENCY_REQUEST_IN_PROGRESS',
      INFRASTRUCTURE_ERROR_MESSAGES.IDEMPOTENCY_REQUEST_IN_PROGRESS,
      ErrorLayer.INFRASTRUCTURE,
      {
        adapterName: IdempotencyInterceptor.name,
        portName: 'IIdempotencyRepository',
        operation: 'lookup',
        module: 'idempotency',
      },
    );
  }

  private replayedError(stored: unknown): ErrorData {
    const { code, message } = (stored ?? {}) as { code?: unknown; message?: unknown };
    return new ErrorData(
      (typeof code === 'string' ? code : 'INTERNAL_SERVER_ERROR') as ErrorData['code'],
      typeof message === 'string' ? message : '',
      ErrorLayer.APPLICATION,
    );
  }
}
