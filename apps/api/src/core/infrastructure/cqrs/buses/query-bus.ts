/**
 * Inspired by quizzy-backend project
 * https://github.com/Franku03/quizzy-backend
 */

import { Injectable } from '@nestjs/common';
import type { QueryBusPort } from '../../../application/cqrs/query-bus.port';
import type { IQueryHandler } from '../../../application/cqrs/query-handler.interface';
import type { IQuery } from '../../../application/cqrs/query.interface';
import { Either } from '../../../types';
import { ErrorData, ErrorLayer } from '../../../errors';

@Injectable()
export class QueryBus implements QueryBusPort {
  private readonly handlers = new Map<Function, IQueryHandler<IQuery, unknown>>();

  public register<TQuery extends IQuery, TResult>(
    queryType: new (...args: never[]) => TQuery,
    handler: IQueryHandler<TQuery, TResult>,
  ): void {
    this.handlers.set(queryType, handler);
  }

  public async execute<TQuery extends IQuery, TResult>(
    query: TQuery,
  ): Promise<Either<ErrorData, TResult>> {
    const queryType = query.constructor as new (...args: never[]) => TQuery;
    const handler = this.handlers.get(queryType) as IQueryHandler<TQuery, TResult> | undefined;

    if (!handler) {
      return Either.left(
        new ErrorData(
          'NO_HANDLER',
          `No handler registered for query: ${queryType.name}`,
          ErrorLayer.APPLICATION,
        ),
      );
    }

    return handler.execute(query);
  }
}
