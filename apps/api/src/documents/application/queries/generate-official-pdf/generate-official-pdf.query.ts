import type { IQuery } from '@core/application/cqrs/query.interface';
import type { OfficialPdfType } from '../../ports/i-pdf-document-generator.interface';

export interface GenerateOfficialPdfProps {
  docType: OfficialPdfType;
  referenceId: string;
}

export class GenerateOfficialPdfQuery implements IQuery {
  public readonly docType: OfficialPdfType;
  public readonly referenceId: string;

  public constructor(props: GenerateOfficialPdfProps) {
    this.docType = props.docType;
    this.referenceId = props.referenceId.trim();
    Object.freeze(this);
  }
}
