/**
 * Inspired by quizzy-backend project
 * https://github.com/Franku03/quizzy-backend
 */

import type { ICommand } from '../../../application/cqrs/command.interface';

export type CommandConstructor = new (...args: never[]) => ICommand;
export type CommandHandlerConstructor = new (...args: never[]) => {
  execute: (...args: never[]) => unknown;
};

export class CommandRegistry {
  private static readonly registrations: {
    command: CommandConstructor;
    handler: CommandHandlerConstructor;
  }[] = [];

  public static register(command: CommandConstructor, handler: CommandHandlerConstructor): void {
    this.registrations.push({ command, handler });
  }

  public static getRegistrations(): ReadonlyArray<{
    command: CommandConstructor;
    handler: CommandHandlerConstructor;
  }> {
    return [...this.registrations];
  }

  public static clear(): void {
    this.registrations.length = 0;
  }
}
