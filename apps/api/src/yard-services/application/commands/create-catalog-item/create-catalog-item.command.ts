import type { ICommand } from '@core/application/cqrs/command.interface';
import type { ServiceProviderType } from '@almacen/contracts';

export interface CreateYardServiceCatalogItemProps {
  warehouseId: string;
  code: string;
  name: string;
  providerType: ServiceProviderType;
  defaultProviderName: string;
  priceUsd: number;
}

export class CreateYardServiceCatalogItemCommand implements ICommand {
  public readonly warehouseId: string;
  public readonly code: string;
  public readonly name: string;
  public readonly providerType: ServiceProviderType;
  public readonly defaultProviderName: string;
  public readonly priceUsd: number;

  public constructor(props: CreateYardServiceCatalogItemProps) {
    this.warehouseId = props.warehouseId;
    this.code = props.code.trim().toUpperCase();
    this.name = props.name.trim();
    this.providerType = props.providerType;
    this.defaultProviderName = props.defaultProviderName.trim();
    this.priceUsd = props.priceUsd;
    Object.freeze(this);
  }
}
