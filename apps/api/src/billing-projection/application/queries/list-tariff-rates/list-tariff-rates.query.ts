import type { IQuery } from '@core/application/cqrs/query.interface';

export class ListTariffRatesQuery implements IQuery {
  public readonly warehouseId?: string;
  public readonly includeInactive: boolean;

  public constructor(warehouseId?: string, includeInactive = false) {
    this.warehouseId = warehouseId;
    this.includeInactive = includeInactive;
    Object.freeze(this);
  }
}
