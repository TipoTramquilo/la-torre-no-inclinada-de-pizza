import type { ICommand } from '@core/application/cqrs/command.interface';

export interface CreateSealingActProps {
  warehouseId: string;
  containerId: string;
  previousSealCode: string;
  newSealCode: string;
  reason: string;
}

export class CreateSealingActCommand implements ICommand {
  public readonly warehouseId: string;
  public readonly containerId: string;
  public readonly previousSealCode: string;
  public readonly newSealCode: string;
  public readonly reason: string;

  public constructor(props: CreateSealingActProps) {
    this.warehouseId = props.warehouseId;
    this.containerId = props.containerId;
    this.previousSealCode = props.previousSealCode.trim().toUpperCase();
    this.newSealCode = props.newSealCode.trim().toUpperCase();
    this.reason = props.reason.trim();
    Object.freeze(this);
  }
}
