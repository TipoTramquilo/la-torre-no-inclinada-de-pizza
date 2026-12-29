import type { ICommand } from '@core/application/cqrs/command.interface';
import type { CargoType, EntryModality } from '@almacen/contracts';

export interface CreateExpedienteProps {
  warehouseId: string;
  masterBl: string;
  vesselName: string;
  voyageNumber: string;
  shippingLine: string;
  entryModality: EntryModality | null;
  cargoType: CargoType;
  customsAgentId: string | null;
  consigneeName: string;
}

export class CreateExpedienteCommand implements ICommand {
  public readonly warehouseId: string;
  public readonly masterBl: string;
  public readonly vesselName: string;
  public readonly voyageNumber: string;
  public readonly shippingLine: string;
  public readonly entryModality: EntryModality | null;
  public readonly cargoType: CargoType;
  public readonly customsAgentId: string | null;
  public readonly consigneeName: string;

  public constructor(props: CreateExpedienteProps) {
    this.warehouseId = props.warehouseId;
    this.masterBl = props.masterBl.trim().toUpperCase();
    this.vesselName = props.vesselName.trim().replaceAll(/\s+/g, ' ').toUpperCase();
    this.voyageNumber = props.voyageNumber.trim().replaceAll(/\s+/g, ' ').toUpperCase();
    this.shippingLine = props.shippingLine.trim();
    this.entryModality = props.entryModality;
    this.cargoType = props.cargoType;
    this.customsAgentId = props.customsAgentId;
    this.consigneeName = props.consigneeName.trim();
    Object.freeze(this);
  }
}
