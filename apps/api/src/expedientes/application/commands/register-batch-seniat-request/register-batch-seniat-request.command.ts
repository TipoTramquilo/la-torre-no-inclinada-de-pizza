import type { ICommand } from '@core/application/cqrs/command.interface';

export interface RegisterBatchSeniatRequestProps {
  warehouseId?: string;
  vesselName: string;
  voyageNumber: string;
  seniatRequestNumber: string;
}

export class RegisterBatchSeniatRequestCommand implements ICommand {
  public readonly warehouseId?: string;
  public readonly vesselName: string;
  public readonly voyageNumber: string;
  public readonly seniatRequestNumber: string;

  public constructor(props: RegisterBatchSeniatRequestProps) {
    this.warehouseId = props.warehouseId;
    this.vesselName = props.vesselName.trim().replaceAll(/\s+/g, ' ').toUpperCase();
    this.voyageNumber = props.voyageNumber.trim().replaceAll(/\s+/g, ' ').toUpperCase();
    this.seniatRequestNumber = props.seniatRequestNumber.trim().toUpperCase();
    Object.freeze(this);
  }
}
