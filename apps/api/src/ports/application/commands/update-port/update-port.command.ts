import type { ICommand } from '@core/application/cqrs/command.interface';

export interface UpdatePortProps {
  portId: string;
  code?: string;
  name?: string;
  city?: string | null;
  isActive?: boolean;
}

export class UpdatePortCommand implements ICommand {
  public readonly portId: string;
  public readonly code?: string;
  public readonly name?: string;
  public readonly city?: string | null;
  public readonly isActive?: boolean;

  public constructor(props: UpdatePortProps) {
    this.portId = props.portId;
    this.code = props.code;
    this.name = props.name;
    this.city = props.city;
    this.isActive = props.isActive;
    Object.freeze(this);
  }
}
