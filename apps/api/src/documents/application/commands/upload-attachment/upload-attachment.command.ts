import type { ICommand } from '@core/application/cqrs/command.interface';

export type AttachmentKind = 'LETTER' | 'MASTER_BL' | 'HOUSE_BL' | 'SENIAT_LIST' | 'OTHER';

export interface UploadAttachmentProps {
  warehouseId: string;
  expedienteId: string;
  documentKind: AttachmentKind;
  fileName: string;
  contentBase64: string;
  uploadedBy: string | null;
}

export class UploadAttachmentCommand implements ICommand {
  public readonly warehouseId: string;
  public readonly expedienteId: string;
  public readonly documentKind: AttachmentKind;
  public readonly fileName: string;
  public readonly contentBase64: string;
  public readonly uploadedBy: string | null;

  public constructor(props: UploadAttachmentProps) {
    this.warehouseId = props.warehouseId;
    this.expedienteId = props.expedienteId;
    this.documentKind = props.documentKind;
    this.fileName = props.fileName.trim();
    this.contentBase64 = props.contentBase64;
    this.uploadedBy = props.uploadedBy;
    Object.freeze(this);
  }
}
