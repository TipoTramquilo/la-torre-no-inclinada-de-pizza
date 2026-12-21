/**
 * Inspired by quizzy-backend project
 * https://github.com/Franku03/quizzy-backend
 */

import type { Either } from '../../types';
import type { ErrorData } from '../../errors';
import type { IQuery } from './query.interface';

export interface QueryBusPort {
  execute<TQuery extends IQuery, TResult>(query: TQuery): Promise<Either<ErrorData, TResult>>;
}
