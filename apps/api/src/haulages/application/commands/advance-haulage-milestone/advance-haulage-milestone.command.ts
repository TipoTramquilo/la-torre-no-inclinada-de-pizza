import type { ICommand } from '@core/application/cqrs/command.interface';
import type { HaulageMilestone } from '@almacen/contracts';

export interface AdvanceHaulageMilestoneProps {
  haulageId: string;
  milestone: HaulageMilestone;
}

export class AdvanceHaulageMilestoneCommand implements ICommand {
  public readonly haulageId: string;
  public readonly milestone: HaulageMilestone;

  public constructor(props: AdvanceHaulageMilestoneProps) {
    this.haulageId = props.haulageId;
    this.milestone = props.milestone;
    Object.freeze(this);
  }
}
