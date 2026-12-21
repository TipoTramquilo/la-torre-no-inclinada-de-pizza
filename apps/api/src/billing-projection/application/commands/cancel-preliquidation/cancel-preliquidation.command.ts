import type { ICommand } from '@core/application/cqrs/command.interface';

export interface CancelPreliquidationProps {
  preliquidationId: string;
  reason: string;
}

export class CancelPreliquidationCommand implements ICommand {
  public readonly preliquidationId: string;
  public readonly reason: string;

  public constructor(props: CancelPreliquidationProps) {
    this.preliquidationId = props.preliquidationId;
    this.reason = props.reason.trim();
    Object.freeze(this);
  }
}
