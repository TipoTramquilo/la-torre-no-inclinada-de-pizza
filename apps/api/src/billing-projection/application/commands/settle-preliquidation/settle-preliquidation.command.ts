import type { ICommand } from '@core/application/cqrs/command.interface';

export interface SettlePreliquidationProps {
  preliquidationId: string;
  paymentReference: string;
}

export class SettlePreliquidationCommand implements ICommand {
  public readonly preliquidationId: string;
  public readonly paymentReference: string;

  public constructor(props: SettlePreliquidationProps) {
    this.preliquidationId = props.preliquidationId;
    this.paymentReference = props.paymentReference.trim().toUpperCase();
    Object.freeze(this);
  }
}
