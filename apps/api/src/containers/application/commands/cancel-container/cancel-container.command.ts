import type { ICommand } from '@core/application/cqrs/command.interface';

export interface CancelContainerProps {
  containerId: string;
  reason: string;
}

export class CancelContainerCommand implements ICommand {
  public readonly containerId: string;
  public readonly reason: string;

  public constructor(props: CancelContainerProps) {
    this.containerId = props.containerId;
    this.reason = props.reason.trim();
    Object.freeze(this);
  }
}
