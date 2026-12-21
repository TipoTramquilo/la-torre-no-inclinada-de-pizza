import { Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import { AppErrorFactory, createApplicationContext } from '@core/errors';
import type { ErrorData } from '@core/errors';
import { APPLICATION_ERROR_MESSAGES } from '@core/errors/contracts/application/application-error-messages';
import type { IAuthorizer } from '@core/application/aspects/auth/authorizer.interface';
import { RequestContext } from '@core/infrastructure/context/request-context';
import type { UserRole } from '@almacen/contracts';

const INTERNAL_OPS_ROLES: ReadonlySet<UserRole> = new Set([
  'OPERATIONS',
  'ADMINISTRATION',
  'MANAGEMENT',
  'EXECUTIVE',
]);

const CREATE_EXPEDIENTE_ROLES: ReadonlySet<UserRole> = new Set([
  'CUSTOMS_AGENT',
  'OPERATIONS',
  'ADMINISTRATION',
  'MANAGEMENT',
  'EXECUTIVE',
]);

@Injectable()
export class OperationsOrAdminAuthorizer implements IAuthorizer<unknown> {
  public authorize(): Promise<Either<ErrorData, void>> {
    const actor = RequestContext.get()?.actor;
    if (!actor?.role || !INTERNAL_OPS_ROLES.has(actor.role)) {
      return Promise.resolve(
        Either.left(
          AppErrorFactory.forbidden(
            createApplicationContext('authorizeExpedienteOperation', {
              resourceType: 'Expediente',
              actorId: actor?.id,
            }),
            APPLICATION_ERROR_MESSAGES.INSUFFICIENT_ROLE,
          ),
        ),
      );
    }
    return Promise.resolve(Either.right(undefined));
  }
}

@Injectable()
export class CreateExpedienteAuthorizer implements IAuthorizer<unknown> {
  public authorize(): Promise<Either<ErrorData, void>> {
    const actor = RequestContext.get()?.actor;
    if (!actor?.role || !CREATE_EXPEDIENTE_ROLES.has(actor.role)) {
      return Promise.resolve(
        Either.left(
          AppErrorFactory.forbidden(
            createApplicationContext('authorizeCreateExpediente', {
              resourceType: 'Expediente',
              actorId: actor?.id,
            }),
            APPLICATION_ERROR_MESSAGES.INSUFFICIENT_ROLE,
          ),
        ),
      );
    }
    return Promise.resolve(Either.right(undefined));
  }
}
