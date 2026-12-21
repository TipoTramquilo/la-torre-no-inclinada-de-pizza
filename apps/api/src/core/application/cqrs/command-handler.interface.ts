/**
 * Inspired by quizzy-backend project
 * https://github.com/Franku03/quizzy-backend
 */

import type { Either } from '../../types';
import type { ErrorData } from '../../errors';
import type { ICommand } from './command.interface';

export interface ICommandHandler<TCommand extends ICommand, TResult> {
  execute(command: TCommand): Promise<Either<ErrorData, TResult>>;
}
