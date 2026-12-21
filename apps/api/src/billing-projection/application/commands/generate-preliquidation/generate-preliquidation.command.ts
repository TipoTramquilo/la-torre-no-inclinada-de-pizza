import type { ICommand } from '@core/application/cqrs/command.interface';

export interface GeneratePreliquidationProps {
  warehouseId: string;
  containerId: string;
  storageUsd: number;
  extraStorageUsd: number;
  servicesUsd: number;
  bolipuertosUsd: number;
  discountUsd: number;
}

export class GeneratePreliquidationCommand implements ICommand {
  public readonly warehouseId: string;
  public readonly containerId: string;
  public readonly storageUsd: number;
  public readonly extraStorageUsd: number;
  public readonly servicesUsd: number;
  public readonly bolipuertosUsd: number;
  public readonly discountUsd: number;

  public constructor(props: GeneratePreliquidationProps) {
    this.warehouseId = props.warehouseId;
    this.containerId = props.containerId;
    this.storageUsd = props.storageUsd;
    this.extraStorageUsd = props.extraStorageUsd;
    this.servicesUsd = props.servicesUsd;
    this.bolipuertosUsd = props.bolipuertosUsd;
    this.discountUsd = props.discountUsd;
    Object.freeze(this);
  }
}
