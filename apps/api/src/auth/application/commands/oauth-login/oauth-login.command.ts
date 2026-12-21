import type { ICommand } from '@core/application/cqrs/command.interface';

export type OAuthProviderName = 'google' | 'microsoft';

export interface OAuthLoginProps {
  provider: OAuthProviderName;
  email: string;
  fullName: string;
}

export class OAuthLoginCommand implements ICommand {
  public readonly provider: OAuthProviderName;
  public readonly email: string;
  public readonly fullName: string;

  public constructor(props: OAuthLoginProps) {
    this.provider = props.provider;
    this.email = props.email.trim().toLowerCase();
    const trimmedName = props.fullName.trim();
    this.fullName = trimmedName.length > 0 ? trimmedName : (this.email.split('@')[0] ?? this.email);
    Object.freeze(this);
  }
}
