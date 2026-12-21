/**
 * Inspired by quizzy-backend project
 * https://github.com/Franku03/quizzy-backend
 */

import { Injectable } from '@nestjs/common';
import type { CommandBusPort } from '../../../application/cqrs/command-bus.port';
import type { ICommandHandler } from '../../../application/cqrs/command-handler.interface';
import type { ICommand } from '../../../application/cqrs/command.interface';
import { Either } from '../../../types';
import { ErrorData, ErrorLayer } from '../../../errors';

@Injectable()
export class CommandBus implements CommandBusPort {
  private readonly handlers = new Map<Function, ICommandHandler<ICommand, unknown>>();

  public register<TCommand extends ICommand, TResult>(
    commandType: new (...args: never[]) => TCommand,
    handler: ICommandHandler<TCommand, TResult>,
  ): void {
    this.handlers.set(commandType, handler);
  }

  public async execute<TCommand extends ICommand, TResult>(
    command: TCommand,
  ): Promise<Either<ErrorData, TResult>> {
    const commandType = command.constructor as new (...args: never[]) => TCommand;
    const handler = this.handlers.get(commandType) as
      | ICommandHandler<TCommand, TResult>
      | undefined;

    if (!handler) {
      return Either.left(
        new ErrorData(
          'NO_HANDLER',
          `No handler registered for command: ${commandType.name}`,
          ErrorLayer.APPLICATION,
        ),
      );
    }

    return handler.execute(command);
  }
}
