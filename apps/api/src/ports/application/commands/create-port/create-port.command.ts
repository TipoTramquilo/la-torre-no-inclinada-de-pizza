import type { ICommand } from '@core/application/cqrs/command.interface';

export interface CreatePortProps {
  code: string;
  name: string;
  city?: string | null;
}

export class CreatePortCommand implements ICommand {
  public readonly code: string;
  public readonly name: string;
  public readonly city: string | null;

  public constructor(props: CreatePortProps) {
    this.code = props.code;
    this.name = props.name;
    this.city = props.city ?? null;
    Object.freeze(this);
  }
}
