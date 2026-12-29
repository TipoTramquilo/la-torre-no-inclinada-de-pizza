import type { ICommand } from '@core/application/cqrs/command.interface';

export interface IssueExitPassProps {
  containerId: string;
  planilla84Number: string;
  siduneaExitPassNumber: string;
}

export class IssueExitPassCommand implements ICommand {
  public readonly containerId: string;
  public readonly planilla84Number: string;
  public readonly siduneaExitPassNumber: string;

  public constructor(props: IssueExitPassProps) {
    this.containerId = props.containerId;
    this.planilla84Number = props.planilla84Number.trim().toUpperCase();
    this.siduneaExitPassNumber = props.siduneaExitPassNumber.trim().toUpperCase();
    Object.freeze(this);
  }
}
