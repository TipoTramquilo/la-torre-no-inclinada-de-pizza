import type { ICommand } from '@core/application/cqrs/command.interface';

export class WithdrawContainerCommand implements ICommand {
  public readonly containerId: string;

  public constructor(containerId: string) {
    this.containerId = containerId;
    Object.freeze(this);
  }
}
