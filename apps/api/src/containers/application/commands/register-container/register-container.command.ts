import type { ICommand } from '@core/application/cqrs/command.interface';

export interface RegisterContainerProps {
  warehouseId: string;
  expedienteId: string;
  siglas: string;
  expectedSealCode: string;
}

export class RegisterContainerCommand implements ICommand {
  public readonly warehouseId: string;
  public readonly expedienteId: string;
  public readonly siglas: string;
  public readonly expectedSealCode: string;

  public constructor(props: RegisterContainerProps) {
    this.warehouseId = props.warehouseId;
    this.expedienteId = props.expedienteId;
    this.siglas = props.siglas.trim().toUpperCase();
    this.expectedSealCode = props.expectedSealCode.trim().toUpperCase();
    Object.freeze(this);
  }
}
