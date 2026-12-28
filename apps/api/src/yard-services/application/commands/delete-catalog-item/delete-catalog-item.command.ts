import type { ICommand } from '@core/application/cqrs/command.interface';

export class DeleteYardServiceCatalogItemCommand implements ICommand {
  public readonly id: string;

  public constructor(id: string) {
    this.id = id;
    Object.freeze(this);
  }
}
