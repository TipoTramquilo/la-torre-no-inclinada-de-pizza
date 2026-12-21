import type { ICommand } from '@core/application/cqrs/command.interface';
import type { CarrierType, HaulageOrigin } from '@almacen/contracts';

export interface CreateHaulageProps {
  warehouseId: string;
  containerId: string;
  carrierType: CarrierType;
  carrierName: string;
  truckPlate: string;
  driverName: string;
  origin: HaulageOrigin;
  scheduledAt: Date;
  agreedCostUsd: number;
}

export class CreateHaulageCommand implements ICommand {
  public readonly warehouseId: string;
  public readonly containerId: string;
  public readonly carrierType: CarrierType;
  public readonly carrierName: string;
  public readonly truckPlate: string;
  public readonly driverName: string;
  public readonly origin: HaulageOrigin;
  public readonly scheduledAt: Date;
  public readonly agreedCostUsd: number;

  public constructor(props: CreateHaulageProps) {
    this.warehouseId = props.warehouseId;
    this.containerId = props.containerId;
    this.carrierType = props.carrierType;
    this.carrierName = props.carrierName.trim();
    this.truckPlate = props.truckPlate.trim().toUpperCase();
    this.driverName = props.driverName.trim();
    this.origin = props.origin;
    this.scheduledAt = props.scheduledAt;
    this.agreedCostUsd = props.agreedCostUsd;
    Object.freeze(this);
  }
}
