import type { ICommand } from '@core/application/cqrs/command.interface';

export interface AttachHouseBlProps {
  expedienteId: string;
  houseBlNumber: string;
  consigneeName: string;
  description: string | null;
}

export class AttachHouseBlCommand implements ICommand {
  public readonly expedienteId: string;
  public readonly houseBlNumber: string;
  public readonly consigneeName: string;
  public readonly description: string | null;

  public constructor(props: AttachHouseBlProps) {
    this.expedienteId = props.expedienteId;
    this.houseBlNumber = props.houseBlNumber.trim().toUpperCase();
    this.consigneeName = props.consigneeName.trim();
    this.description = props.description?.trim() ?? null;
    Object.freeze(this);
  }
}
