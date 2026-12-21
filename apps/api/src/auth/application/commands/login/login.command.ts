import type { ICommand } from '@core/application/cqrs/command.interface';

export interface LoginProps {
  email: string;
  password: string;
}

export class LoginCommand implements ICommand {
  public readonly email: string;
  public readonly password: string;

  public constructor(props: LoginProps) {
    this.email = props.email.trim().toLowerCase();
    this.password = props.password;
    Object.freeze(this);
  }
}
