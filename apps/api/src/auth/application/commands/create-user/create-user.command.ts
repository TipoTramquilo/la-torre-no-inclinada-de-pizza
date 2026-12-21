import type { ICommand } from '@core/application/cqrs/command.interface';
import type { UserRole } from '@almacen/contracts';

export interface CreateUserProps {
  email: string;
  fullName: string;
  password: string;
  role: UserRole;
  warehouseId: string | null;
}

export class CreateUserCommand implements ICommand {
  public readonly email: string;
  public readonly fullName: string;
  public readonly password: string;
  public readonly role: UserRole;
  public readonly warehouseId: string | null;

  public constructor(props: CreateUserProps) {
    this.email = props.email.trim().toLowerCase();
    this.fullName = props.fullName.trim();
    this.password = props.password;
    this.role = props.role;
    this.warehouseId = props.warehouseId;
    Object.freeze(this);
  }
}
