import type { ICommand } from '@core/application/cqrs/command.interface';

export interface ReassignContainerProps {
  containerId: string;
  targetExpedienteId: string;
}

export class ReassignContainerCommand implements ICommand {
  public readonly containerId: string;
  public readonly targetExpedienteId: string;

  public constructor(props: ReassignContainerProps) {
    this.containerId = props.containerId;
    this.targetExpedienteId = props.targetExpedienteId;
    Object.freeze(this);
  }
}
