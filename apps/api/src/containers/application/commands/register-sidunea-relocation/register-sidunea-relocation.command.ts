import type { ICommand } from '@core/application/cqrs/command.interface';

export interface RegisterSiduneaRelocationProps {
  containerId: string;
  siduneaReference: string;
}

export class RegisterSiduneaRelocationCommand implements ICommand {
  public readonly containerId: string;
  public readonly siduneaReference: string;

  public constructor(props: RegisterSiduneaRelocationProps) {
    this.containerId = props.containerId;
    this.siduneaReference = props.siduneaReference.trim().toUpperCase();
    Object.freeze(this);
  }
}
