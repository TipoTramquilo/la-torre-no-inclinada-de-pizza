import type { ICommand } from '@core/application/cqrs/command.interface';
import type { ServiceProviderType } from '@almacen/contracts';

export interface UpdateYardServiceCatalogItemProps {
  id: string;
  code?: string;
  name?: string;
  providerType?: ServiceProviderType;
  defaultProviderName?: string;
  priceUsd?: number;
  isActive?: boolean;
}

export class UpdateYardServiceCatalogItemCommand implements ICommand {
  public readonly id: string;
  public readonly code?: string;
  public readonly name?: string;
  public readonly providerType?: ServiceProviderType;
  public readonly defaultProviderName?: string;
  public readonly priceUsd?: number;
  public readonly isActive?: boolean;

  public constructor(props: UpdateYardServiceCatalogItemProps) {
    this.id = props.id;
    this.code = props.code?.trim().toUpperCase();
    this.name = props.name?.trim();
    this.providerType = props.providerType;
    this.defaultProviderName = props.defaultProviderName?.trim();
    this.priceUsd = props.priceUsd;
    this.isActive = props.isActive;
    Object.freeze(this);
  }
}
