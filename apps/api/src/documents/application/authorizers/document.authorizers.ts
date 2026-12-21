import { Injectable } from '@nestjs/common';
import type { UserRole } from '@almacen/contracts';
import { Either } from '@core/types';
import { AppErrorFactory, createApplicationContext } from '@core/errors';
import type { ErrorData } from '@core/errors';
import { APPLICATION_ERROR_MESSAGES } from '@core/errors/contracts/application/application-error-messages';
import type { IAuthorizer } from '@core/application/aspects/auth/authorizer.interface';
import { RequestContext } from '@core/infrastructure/context/request-context';
import { PostgresClient } from '../../../database/infrastructure/postgres/client/postgres.client';
import type { OfficialPdfType } from '../ports/i-pdf-document-generator.interface';

const GLOBAL_WAREHOUSE_ROLES: ReadonlySet<UserRole> = new Set([
  'ADMINISTRATION',
  'MANAGEMENT',
  'EXECUTIVE',
]);

interface ResourceOwnershipRow {
  warehouse_id: string | null;
  customs_agent_id: string | null;
}

interface ExpedienteAttachmentInput {
  readonly expedienteId: string;
  readonly warehouseId?: string;
}

interface AttachmentDownloadInput {
  readonly attachmentId: string;
}

interface OfficialPdfInput {
  readonly docType: OfficialPdfType;
  readonly referenceId: string;
}

function canAccessResource(
  actor: NonNullable<ReturnType<typeof RequestContext.get>>['actor'],
  row: ResourceOwnershipRow,
): boolean {
  if (!actor?.role) return false;
  if (actor.role === 'CUSTOMS_AGENT') {
    return row.customs_agent_id === actor.id;
  }
  if (actor.warehouseId && !GLOBAL_WAREHOUSE_ROLES.has(actor.role)) {
    return row.warehouse_id === actor.warehouseId;
  }
  return true;
}

@Injectable()
export class ExpedienteAttachmentAuthorizer implements IAuthorizer<ExpedienteAttachmentInput> {
  public constructor(private readonly db: PostgresClient) {}

  public async authorize(input: ExpedienteAttachmentInput): Promise<Either<ErrorData, void>> {
    const actor = RequestContext.get()?.actor;
    if (!actor?.role) {
      return Either.left(
        AppErrorFactory.forbidden(
          createApplicationContext('authorizeExpedienteAttachment', {
            resourceType: 'Expediente',
            resourceTargetId: input.expedienteId,
          }),
          APPLICATION_ERROR_MESSAGES.INSUFFICIENT_ROLE,
        ),
      );
    }

    const res = await this.db.query<ResourceOwnershipRow>(
      `SELECT warehouse_id, customs_agent_id
       FROM expedientes
       WHERE id = $1
       LIMIT 1`,
      [input.expedienteId],
    );

    const row = res.rows[0];
    if (!row || !canAccessResource(actor, row)) {
      return Either.left(
        AppErrorFactory.notFound(
          createApplicationContext('authorizeExpedienteAttachment', {
            resourceType: 'Expediente',
            resourceTargetId: input.expedienteId,
            actorId: actor.id,
          }),
          APPLICATION_ERROR_MESSAGES.EXPEDIENTE_NOT_FOUND,
        ),
      );
    }

    if (input.warehouseId && row.warehouse_id && input.warehouseId !== row.warehouse_id) {
      return Either.left(
        AppErrorFactory.forbidden(
          createApplicationContext('authorizeExpedienteAttachment', {
            resourceType: 'Expediente',
            resourceTargetId: input.expedienteId,
            actorId: actor.id,
          }),
          APPLICATION_ERROR_MESSAGES.INSUFFICIENT_ROLE,
        ),
      );
    }

    return Either.right(undefined);
  }
}

@Injectable()
export class AttachmentDownloadAuthorizer implements IAuthorizer<AttachmentDownloadInput> {
  public constructor(private readonly db: PostgresClient) {}

  public async authorize(input: AttachmentDownloadInput): Promise<Either<ErrorData, void>> {
    const actor = RequestContext.get()?.actor;
    if (!actor?.role) {
      return Either.left(
        AppErrorFactory.forbidden(
          createApplicationContext('authorizeAttachmentDownload', {
            resourceType: 'Expediente',
            resourceTargetId: input.attachmentId,
          }),
          APPLICATION_ERROR_MESSAGES.INSUFFICIENT_ROLE,
        ),
      );
    }

    const res = await this.db.query<ResourceOwnershipRow>(
      `SELECT e.warehouse_id, e.customs_agent_id
       FROM expediente_attachments a
       INNER JOIN expedientes e ON e.id = a.expediente_id
       WHERE a.id = $1
       LIMIT 1`,
      [input.attachmentId],
    );

    const row = res.rows[0];
    if (!row || !canAccessResource(actor, row)) {
      return Either.left(
        AppErrorFactory.notFound(
          createApplicationContext('authorizeAttachmentDownload', {
            resourceType: 'Expediente',
            resourceTargetId: input.attachmentId,
            actorId: actor.id,
          }),
          APPLICATION_ERROR_MESSAGES.EXPEDIENTE_NOT_FOUND,
        ),
      );
    }

    return Either.right(undefined);
  }
}

@Injectable()
export class OfficialPdfAccessAuthorizer implements IAuthorizer<OfficialPdfInput> {
  public constructor(private readonly db: PostgresClient) {}

  public async authorize(input: OfficialPdfInput): Promise<Either<ErrorData, void>> {
    const actor = RequestContext.get()?.actor;
    if (!actor?.role) {
      return Either.left(
        AppErrorFactory.forbidden(
          createApplicationContext('authorizeOfficialPdf', {
            resourceType: 'Document',
            resourceTargetId: input.referenceId,
          }),
          APPLICATION_ERROR_MESSAGES.INSUFFICIENT_ROLE,
        ),
      );
    }

    const row = await this.loadOwnership(input.docType, input.referenceId);
    if (!row || !canAccessResource(actor, row)) {
      return Either.left(
        AppErrorFactory.notFound(
          createApplicationContext('authorizeOfficialPdf', {
            resourceType: 'Document',
            resourceTargetId: input.referenceId,
            actorId: actor.id,
          }),
          APPLICATION_ERROR_MESSAGES.EXPEDIENTE_NOT_FOUND,
        ),
      );
    }

    return Either.right(undefined);
  }

  private async loadOwnership(
    docType: OfficialPdfType,
    referenceId: string,
  ): Promise<ResourceOwnershipRow | undefined> {
    if (docType === 'SERVICE_SHEET') {
      const res = await this.db.query<ResourceOwnershipRow>(
        `SELECT e.warehouse_id, e.customs_agent_id
         FROM service_sheets s
         INNER JOIN containers c ON c.id = s.container_id
         INNER JOIN expedientes e ON e.id = c.expediente_id
         WHERE s.sheet_number = $1 OR s.id::text = $1
         LIMIT 1`,
        [referenceId],
      );
      return res.rows[0];
    }

    if (docType === 'PRELIQUIDATION') {
      const res = await this.db.query<ResourceOwnershipRow>(
        `SELECT e.warehouse_id, e.customs_agent_id
         FROM preliquidations p
         INNER JOIN containers c ON c.id = p.container_id
         INNER JOIN expedientes e ON e.id = c.expediente_id
         WHERE p.correlative = $1 OR p.id::text = $1
         LIMIT 1`,
        [referenceId],
      );
      return res.rows[0];
    }

    if (docType === 'SEALING_ACT') {
      const res = await this.db.query<ResourceOwnershipRow>(
        `SELECT e.warehouse_id, e.customs_agent_id
         FROM sealing_acts a
         INNER JOIN containers c ON c.id = a.container_id
         INNER JOIN expedientes e ON e.id = c.expediente_id
         WHERE a.id::text = $1 OR c.siglas = $1
         ORDER BY a.issued_at DESC
         LIMIT 1`,
        [referenceId],
      );
      return res.rows[0];
    }

    const res = await this.db.query<ResourceOwnershipRow>(
      `SELECT e.warehouse_id, e.customs_agent_id
       FROM containers c
       INNER JOIN expedientes e ON e.id = c.expediente_id
       WHERE c.siglas = $1 OR c.id::text = $1
       LIMIT 1`,
      [referenceId],
    );
    return res.rows[0];
  }
}
