import type { ICommand } from '@core/application/cqrs/command.interface';

export class LogoutCommand implements ICommand {
  public readonly accessToken: string;

  public constructor(accessToken: string) {
    this.accessToken = accessToken;
    Object.freeze(this);
  }
}
