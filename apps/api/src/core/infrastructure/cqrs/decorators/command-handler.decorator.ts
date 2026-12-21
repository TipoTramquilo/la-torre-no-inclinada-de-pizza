/**
 * Inspired by quizzy-backend project
 * https://github.com/Franku03/quizzy-backend
 */

import type { ICommand } from '../../../application/cqrs/command.interface';
import type { ICommandHandler } from '../../../application/cqrs/command-handler.interface';
import { CommandRegistry } from '../registries/command.registry';

export function CommandHandler<TCommand extends ICommand, TResult>(
  command: new (...args: never[]) => TCommand,
) {
  return function <THandler extends new (...args: never[]) => ICommandHandler<TCommand, TResult>>(
    handlerClass: THandler,
  ): THandler {
    CommandRegistry.register(command, handlerClass);
    return handlerClass;
  };
}
