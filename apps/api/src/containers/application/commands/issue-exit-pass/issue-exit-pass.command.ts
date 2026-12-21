import type { ICommand } from '@core/application/cqrs/command.interface';

export interface IssueExitPassProps {
  containerId: string;
  planilla84Number: string;
  siduneaExitPassNumber?: string;
  exitPassNumber: string;
}

export class IssueExitPassCommand implements ICommand {
  public readonly containerId: string;
  public readonly planilla84Number: string;
  public readonly siduneaExitPassNumber: string;
  public readonly exitPassNumber: string;

  public constructor(props: IssueExitPassProps) {
    this.containerId = props.containerId;
    this.planilla84Number = props.planilla84Number.trim().toUpperCase();
    this.siduneaExitPassNumber = (props.siduneaExitPassNumber ?? props.exitPassNumber)
      .trim()
      .toUpperCase();
    this.exitPassNumber = props.exitPassNumber.trim().toUpperCase();
    Object.freeze(this);
  }
}
