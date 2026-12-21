import type { ICommand } from '@core/application/cqrs/command.interface';

export interface CreateTariffRateProps {
  warehouseId: string;
  code: string;
  name: string;
  priceUsd: number;
}

export class CreateTariffRateCommand implements ICommand {
  public readonly warehouseId: string;
  public readonly code: string;
  public readonly name: string;
  public readonly priceUsd: number;

  public constructor(props: CreateTariffRateProps) {
    this.warehouseId = props.warehouseId;
    this.code = props.code.trim().toUpperCase();
    this.name = props.name.trim();
    this.priceUsd = props.priceUsd;
    Object.freeze(this);
  }
}
