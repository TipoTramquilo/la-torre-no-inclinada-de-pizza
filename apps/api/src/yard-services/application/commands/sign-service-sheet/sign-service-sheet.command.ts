import type { ICommand } from '@core/application/cqrs/command.interface';
import type { SignatureRole } from '@almacen/contracts';

export interface SignServiceSheetProps {
  sheetId: string;
  signatureRole: SignatureRole;
}

export class SignServiceSheetCommand implements ICommand {
  public readonly sheetId: string;
  public readonly signatureRole: SignatureRole;

  public constructor(props: SignServiceSheetProps) {
    this.sheetId = props.sheetId;
    this.signatureRole = props.signatureRole;
    Object.freeze(this);
  }
}
