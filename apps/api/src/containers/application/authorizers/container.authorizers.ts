import { Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import { AppErrorFactory, createApplicationContext } from '@core/errors';
import type { ErrorData } from '@core/errors';
import { APPLICATION_ERROR_MESSAGES } from '@core/errors/contracts/application/application-error-messages';
import type { IAuthorizer } from '@core/application/aspects/auth/authorizer.interface';
import { RequestContext } from '@core/infrastructure/context/request-context';
import type { UserRole } from '@almacen/contracts';

const YARD_RECEIPT_ROLES: ReadonlySet<UserRole> = new Set([
  'YARD_STAFF',
  'OPERATIONS',
  'ADMINISTRATION',
  'MANAGEMENT',
  'EXECUTIVE',
]);

const ADMINISTRATION_ROLES: ReadonlySet<UserRole> = new Set([
  'ADMINISTRATION',
  'OPERATIONS',
  'MANAGEMENT',
  'EXECUTIVE',
]);

function checkRole(
  allowed: ReadonlySet<UserRole>,
  operation: string,
): Promise<Either<ErrorData, void>> {
  const actor = RequestContext.get()?.actor;
  if (!actor?.role || !allowed.has(actor.role)) {
    return Promise.resolve(
      Either.left(
        AppErrorFactory.forbidden(
          createApplicationContext(operation, {
            resourceType: 'Container',
            actorId: actor?.id,
          }),
          APPLICATION_ERROR_MESSAGES.INSUFFICIENT_ROLE,
        ),
      ),
    );
  }
  return Promise.resolve(Either.right(undefined));
}

@Injectable()
export class YardStaffOrOperationsAuthorizer implements IAuthorizer<unknown> {
  public authorize(): Promise<Either<ErrorData, void>> {
    return checkRole(YARD_RECEIPT_ROLES, 'authorizeYardContainerOperation');
  }
}

@Injectable()
export class ContainerAdminAuthorizer implements IAuthorizer<unknown> {
  public authorize(): Promise<Either<ErrorData, void>> {
    return checkRole(ADMINISTRATION_ROLES, 'authorizeContainerAdministration');
  }
}
