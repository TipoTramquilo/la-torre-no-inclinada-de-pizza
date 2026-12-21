import type { ICommand } from '@core/application/cqrs/command.interface';

export interface CreatePositioningBatchProps {
  warehouseId: string;
  scheduledFor: string;
  sourceFileName: string | null;
  siglasList: readonly string[];
}

export class CreatePositioningBatchCommand implements ICommand {
  public readonly warehouseId: string;
  public readonly scheduledFor: string;
  public readonly sourceFileName: string | null;
  public readonly siglasList: readonly string[];

  public constructor(props: CreatePositioningBatchProps) {
    this.warehouseId = props.warehouseId;
    this.scheduledFor = props.scheduledFor;
    this.sourceFileName = props.sourceFileName?.trim() ?? null;
    this.siglasList = [...new Set(props.siglasList.map((s) => s.trim().toUpperCase()).filter(Boolean))];
    Object.freeze(this);
  }
}
