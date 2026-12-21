import type { ICommand } from '@core/application/cqrs/command.interface';

export interface RegisterSeniatRequestProps {
  expedienteId: string;
  seniatRequestNumber: string;
}

export class RegisterSeniatRequestCommand implements ICommand {
  public readonly expedienteId: string;
  public readonly seniatRequestNumber: string;

  public constructor(props: RegisterSeniatRequestProps) {
    this.expedienteId = props.expedienteId;
    this.seniatRequestNumber = props.seniatRequestNumber.trim().toUpperCase();
    Object.freeze(this);
  }
}
