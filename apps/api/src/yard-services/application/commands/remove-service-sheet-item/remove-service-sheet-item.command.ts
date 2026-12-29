import type { ICommand } from '@core/application/cqrs/command.interface';

export interface RemoveServiceSheetItemProps {
  sheetId: string;
  catalogServiceId: string;
}

export class RemoveServiceSheetItemCommand implements ICommand {
  public readonly sheetId: string;
  public readonly catalogServiceId: string;

  public constructor(props: RemoveServiceSheetItemProps) {
    this.sheetId = props.sheetId;
    this.catalogServiceId = props.catalogServiceId;
    Object.freeze(this);
  }
}
