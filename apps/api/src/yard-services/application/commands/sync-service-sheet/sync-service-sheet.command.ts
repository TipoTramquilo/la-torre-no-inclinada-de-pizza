import type { ICommand } from '@core/application/cqrs/command.interface';

export interface SyncServiceSheetProps {
  warehouseId: string;
  containerId: string;
  catalogServiceIds: string[];
}

export class SyncServiceSheetCommand implements ICommand {
  public readonly warehouseId: string;
  public readonly containerId: string;
  public readonly catalogServiceIds: readonly string[];

  public constructor(props: SyncServiceSheetProps) {
    this.warehouseId = props.warehouseId;
    this.containerId = props.containerId;
    this.catalogServiceIds = Object.freeze([...new Set(props.catalogServiceIds)]);
    Object.freeze(this);
  }
}
