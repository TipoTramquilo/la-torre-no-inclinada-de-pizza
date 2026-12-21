import type { ICommand } from '@core/application/cqrs/command.interface';
import type { ContainerSize } from '@almacen/contracts';

export interface RegisterContainerProps {
  warehouseId: string;
  expedienteId: string;
  siglas: string;
  size: ContainerSize;
  expectedSealCode: string;
}

export class RegisterContainerCommand implements ICommand {
  public readonly warehouseId: string;
  public readonly expedienteId: string;
  public readonly siglas: string;
  public readonly size: ContainerSize;
  public readonly expectedSealCode: string;

  public constructor(props: RegisterContainerProps) {
    this.warehouseId = props.warehouseId;
    this.expedienteId = props.expedienteId;
    this.siglas = props.siglas.trim().toUpperCase();
    this.size = props.size;
    this.expectedSealCode = props.expectedSealCode.trim().toUpperCase();
    Object.freeze(this);
  }
}
