import type { ICommand } from '@core/application/cqrs/command.interface';
import type { EntryModality } from '@almacen/contracts';

export interface UpdateExpedienteModalityProps {
  expedienteId: string;
  entryModality: EntryModality;
}

export class UpdateExpedienteModalityCommand implements ICommand {
  public readonly expedienteId: string;
  public readonly entryModality: EntryModality;

  public constructor(props: UpdateExpedienteModalityProps) {
    this.expedienteId = props.expedienteId;
    this.entryModality = props.entryModality;
    Object.freeze(this);
  }
}
