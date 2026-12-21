import type { ICommand } from '@core/application/cqrs/command.interface';

export interface RegisterContainerProps {
  warehouseId: string;
  expedienteId: string;
  siglas: string;
  merchandiseType?: string;
  expectedSealCode: string;
}

export class RegisterContainerCommand implements ICommand {
  public readonly warehouseId: string;
  public readonly expedienteId: string;
  public readonly siglas: string;
  public readonly merchandiseType: string;
  public readonly expectedSealCode: string;

  public constructor(props: RegisterContainerProps) {
    this.warehouseId = props.warehouseId;
    this.expedienteId = props.expedienteId;
    this.siglas = props.siglas.trim().toUpperCase();
    this.merchandiseType = (props.merchandiseType ?? 'GENERAL').trim().toUpperCase();
    this.expectedSealCode = props.expectedSealCode.trim().toUpperCase();
    Object.freeze(this);
  }
}
