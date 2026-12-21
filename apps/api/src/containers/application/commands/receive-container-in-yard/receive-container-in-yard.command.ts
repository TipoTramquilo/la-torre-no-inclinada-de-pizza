import type { ICommand } from '@core/application/cqrs/command.interface';

export interface ReceiveContainerInYardProps {
  containerId: string;
  observedSiglas: string;
  observedSealCode: string;
  yardSlot: string;
  notes: string | null;
}

export class ReceiveContainerInYardCommand implements ICommand {
  public readonly containerId: string;
  public readonly observedSiglas: string;
  public readonly observedSealCode: string;
  public readonly yardSlot: string;
  public readonly notes: string | null;

  public constructor(props: ReceiveContainerInYardProps) {
    this.containerId = props.containerId;
    this.observedSiglas = props.observedSiglas.trim().toUpperCase();
    this.observedSealCode = props.observedSealCode.trim().toUpperCase();
    this.yardSlot = props.yardSlot.trim().toUpperCase();
    this.notes = props.notes?.trim() ?? null;
    Object.freeze(this);
  }
}
