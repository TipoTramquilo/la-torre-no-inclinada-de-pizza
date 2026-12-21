import type { ICommand } from '@core/application/cqrs/command.interface';
import type { CustomsChannel } from '@almacen/contracts';

export interface AssignCustomsChannelProps {
  containerId: string;
  channel: CustomsChannel;
}

export class AssignCustomsChannelCommand implements ICommand {
  public readonly containerId: string;
  public readonly channel: CustomsChannel;

  public constructor(props: AssignCustomsChannelProps) {
    this.containerId = props.containerId;
    this.channel = props.channel;
    Object.freeze(this);
  }
}
