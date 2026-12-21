import { Inject, Injectable } from '@nestjs/common';
import type { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type { IQueryHandler } from '@core/application/cqrs/query-handler.interface';
import { QueryHandler } from '@core/infrastructure/cqrs/decorators/query-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { Authorize } from '@core/application/aspects/auth/authorize.decorator';
import { OfficialPdfAccessAuthorizer } from '../../authorizers/document.authorizers';
import { DOCUMENTS_TOKENS } from '../../dependency-tokens/documents.tokens';
import type {
  GeneratedPdf,
  IPdfDocumentGenerator,
  OfficialPdfPayload,
  OfficialPdfType,
} from '../../ports/i-pdf-document-generator.interface';
import { PostgresOfficialPdfDataReader } from '../../../infrastructure/postgres/official-pdf-data.reader.postgres';
import { GenerateOfficialPdfQuery } from './generate-official-pdf.query';

const DOC_META: Record<
  OfficialPdfType,
  { title: string; subtitle: string; signatureBoxes: readonly string[] }
> = {
  RECEIPT_ACT: {
    title: 'ACTA DE RECEPCION DE CONTENEDOR',
    subtitle: 'Control de ingreso fisico y verificacion de precintos',
    signatureBoxes: ['Encargado de Patio', 'Transportista / Chofer'],
  },
  SERVICE_SHEET: {
    title: 'Hoja de Servicios de Patio',
    subtitle: 'Constancia oficial de servicios prestados',
    signatureBoxes: ['Funcionario Aduanero', 'Agente Aduanal', 'Encargado de Patio'],
  },
  SEALING_ACT: {
    title: 'Acta de Precintaje',
    subtitle: 'Control de apertura y colocacion de nuevo precinto',
    signatureBoxes: ['Funcionario Aduanero', 'Agente Aduanal', 'Encargado de Patio'],
  },
  EXIT_PASS: {
    title: 'PASE DE SALIDA',
    subtitle: 'Autorizacion de retiro de contenedor',
    signatureBoxes: ['Administracion', 'Seguridad / Garita', 'Chofer Retirante'],
  },
  PRELIQUIDATION: {
    title: 'PRELIQUIDACION DE SERVICIOS',
    subtitle: 'Resumen de cargos en USD y Bs (Documento no fiscal)',
    signatureBoxes: ['Elaborado por Administracion', 'Recibido por Agente Aduanal'],
  },
};

@Injectable()
@Log()
@Authorize(OfficialPdfAccessAuthorizer)
@QueryHandler(GenerateOfficialPdfQuery)
export class GenerateOfficialPdfHandler implements IQueryHandler<
  GenerateOfficialPdfQuery,
  GeneratedPdf
> {
  public constructor(
    @Inject(DOCUMENTS_TOKENS.PDF_GENERATOR)
    private readonly pdfGenerator: IPdfDocumentGenerator,
    private readonly dataReader: PostgresOfficialPdfDataReader,
  ) {}

  public async execute(query: GenerateOfficialPdfQuery): Promise<Either<ErrorData, GeneratedPdf>> {
    const meta = DOC_META[query.docType];
    const data = await this.dataReader.loadDocumentData(query.docType, query.referenceId);

    const payload: OfficialPdfPayload = {
      docType: query.docType,
      referenceId: query.referenceId,
      title: meta.title,
      subtitle: meta.subtitle,
      fields: data.fields,
      metaGrid: data.metaGrid,
      table: data.table,
      signatureBoxes: meta.signatureBoxes,
    };

    return this.pdfGenerator.generate(payload);
  }
}
