/**
 * Inspired by quizzy-backend project
 * https://github.com/Franku03/quizzy-backend
 */

import type { IQuery } from '../../../application/cqrs/query.interface';
import type { IQueryHandler } from '../../../application/cqrs/query-handler.interface';
import { QueryRegistry } from '../registries/query.registry';

export function QueryHandler<TQuery extends IQuery, TResult>(
  query: new (...args: never[]) => TQuery,
) {
  return function <THandler extends new (...args: never[]) => IQueryHandler<TQuery, TResult>>(
    handlerClass: THandler,
  ): THandler {
    QueryRegistry.register(query, handlerClass);
    return handlerClass;
  };
}
