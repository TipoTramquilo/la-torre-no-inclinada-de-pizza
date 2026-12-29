import type { ICommand } from '@core/application/cqrs/command.interface';
import type { TariffRateKind } from '@almacen/contracts';

export interface CreateTariffRateProps {
  warehouseId: string;
  code: string;
  name: string;
  kind?: TariffRateKind;
  priceUsd: number;
}

export class CreateTariffRateCommand implements ICommand {
  public readonly warehouseId: string;
  public readonly code: string;
  public readonly name: string;
  public readonly kind: TariffRateKind;
  public readonly priceUsd: number;

  public constructor(props: CreateTariffRateProps) {
    this.warehouseId = props.warehouseId;
    this.code = props.code.trim().toUpperCase();
    this.name = props.name.trim();
    this.kind = props.kind ?? 'OTHER';
    this.priceUsd = props.priceUsd;
    Object.freeze(this);
  }
}
