import type { ICommand } from '@core/application/cqrs/command.interface';

export interface ImportPositioningFileProps {
  warehouseId: string;
  scheduledFor: string;
  fileName: string;
  contentBase64: string;
}

export class ImportPositioningFileCommand implements ICommand {
  public readonly warehouseId: string;
  public readonly scheduledFor: string;
  public readonly fileName: string;
  public readonly contentBase64: string;

  public constructor(props: ImportPositioningFileProps) {
    this.warehouseId = props.warehouseId;
    this.scheduledFor = props.scheduledFor;
    this.fileName = props.fileName.trim();
    this.contentBase64 = props.contentBase64;
    Object.freeze(this);
  }
}
