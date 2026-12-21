import type { ICommand } from '@core/application/cqrs/command.interface';

export interface CreateWarehouseProps {
  code: string;
  name: string;
}

export class CreateWarehouseCommand implements ICommand {
  public readonly code: string;
  public readonly name: string;

  public constructor(props: CreateWarehouseProps) {
    this.code = props.code.trim().toUpperCase();
    this.name = props.name.trim();
    Object.freeze(this);
  }
}
