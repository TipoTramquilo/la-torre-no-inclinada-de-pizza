import type { ICommand } from '@core/application/cqrs/command.interface';

export interface ConfirmBolipuertosPaymentProps {
  containerId: string;
  paymentReference: string;
}

export class ConfirmBolipuertosPaymentCommand implements ICommand {
  public readonly containerId: string;
  public readonly paymentReference: string;

  public constructor(props: ConfirmBolipuertosPaymentProps) {
    this.containerId = props.containerId;
    this.paymentReference = props.paymentReference.trim().toUpperCase();
    Object.freeze(this);
  }
}
