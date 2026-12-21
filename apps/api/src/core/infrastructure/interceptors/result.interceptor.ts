/**
 * Inspired by quizzy-backend project
 * https://github.com/Franku03/quizzy-backend
 */

import type { NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import type { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { Either } from '../../types/either';
import type { ErrorData } from '../../errors/error-data';

@Injectable()
export class ResultInterceptor implements NestInterceptor {
  public intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      map((result) => {
        if (!Either.isEither<ErrorData, unknown>(result)) return result;
        if (result.isRight()) return result.getRight();

        throw result.getLeft();
      }),
    );
  }
}
