/**
 * Inspired by quizzy-backend project
 * https://github.com/Franku03/quizzy-backend
 */

import type { Either } from '../../types';
import type { ErrorData } from '../../errors';
import type { IQuery } from './query.interface';

export interface IQueryHandler<TQuery extends IQuery, TResult> {
  execute(query: TQuery): Promise<Either<ErrorData, TResult>>;
}
