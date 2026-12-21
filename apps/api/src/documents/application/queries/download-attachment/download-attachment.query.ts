import type { IQuery } from '@core/application/cqrs/query.interface';

export class DownloadAttachmentQuery implements IQuery {
  public readonly attachmentId: string;

  public constructor(attachmentId: string) {
    this.attachmentId = attachmentId;
    Object.freeze(this);
  }
}
