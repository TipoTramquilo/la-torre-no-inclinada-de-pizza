import type { ICommand } from '@core/application/cqrs/command.interface';

export interface UpdateTariffRateProps {
  id: string;
  name?: string;
  priceUsd?: number;
  isActive?: boolean;
}

export class UpdateTariffRateCommand implements ICommand {
  public readonly id: string;
  public readonly name?: string;
  public readonly priceUsd?: number;
  public readonly isActive?: boolean;

  public constructor(props: UpdateTariffRateProps) {
    this.id = props.id;
    this.name = props.name?.trim();
    this.priceUsd = props.priceUsd;
    this.isActive = props.isActive;
    Object.freeze(this);
  }
}
