import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import { AppErrorFactory, createApplicationContext } from '@core/errors';
import type { ErrorData } from '@core/errors';
import { APPLICATION_ERROR_MESSAGES } from '@core/errors/contracts/application/application-error-messages';
import type { ICommandHandler } from '@core/application/cqrs/command-handler.interface';
import { CommandHandler } from '@core/infrastructure/cqrs/decorators/command-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { Authorize } from '@core/application/aspects/auth/authorize.decorator';
import { Audit } from '@core/application/aspects/audit/audit.decorator';
import { YardStaffOrOperationsAuthorizer } from '../../../../containers/application/authorizers/container.authorizers';
import { YARD_SERVICES_TOKENS } from '../../dependency-tokens/yard-services.tokens';
import type {
  IYardServicesRepository,
  ServiceSheetRecord,
} from '../../ports/i-yard-services-repository.interface';
import {
  toServiceSheetReadModel,
  type SignServiceSheetResponse,
} from '../../dtos/queries/service-sheet.read-model.dto';
import { SignServiceSheetCommand } from './sign-service-sheet.command';

@Injectable()
@Log()
@Authorize(YardStaffOrOperationsAuthorizer)
@Audit<SignServiceSheetCommand>({
  action: 'SERVICE_SHEET_SIGNED',
  resourceType: 'ServiceSheet',
  resourceIdFrom: (cmd) => cmd.sheetId,
})
@CommandHandler(SignServiceSheetCommand)
export class SignServiceSheetHandler
  implements ICommandHandler<SignServiceSheetCommand, SignServiceSheetResponse>
{
  public constructor(
    @Inject(YARD_SERVICES_TOKENS.REPOSITORY)
    private readonly repository: IYardServicesRepository,
  ) {}

  public async execute(
    command: SignServiceSheetCommand,
  ): Promise<Either<ErrorData, SignServiceSheetResponse>> {
    const loaded = await this.repository.findServiceSheetById(command.sheetId);
    if (loaded.isLeft()) return Either.left(loaded.getLeft());

    const existing = this.mustExistServiceSheet(loaded.getRight(), command.sheetId);
    if (existing.isLeft()) return Either.left(existing.getLeft());

    const open = this.mustNotBeFullySigned(existing.getRight());
    if (open.isLeft()) return Either.left(open.getLeft());

    const signed = await this.repository.signServiceSheet(command.sheetId, command.signatureRole);
    if (signed.isLeft()) return Either.left(signed.getLeft());

    return Either.right(toServiceSheetReadModel(signed.getRight()));
  }

  private mustExistServiceSheet(
    sheet: ServiceSheetRecord | undefined,
    sheetId: string,
  ): Either<ErrorData, ServiceSheetRecord> {
    if (!sheet) {
      return Either.left(
        AppErrorFactory.notFound(
          createApplicationContext('signServiceSheet', {
            resourceType: 'ServiceSheet',
            resourceTargetId: sheetId,
          }),
          APPLICATION_ERROR_MESSAGES.SERVICE_SHEET_NOT_FOUND,
        ),
      );
    }
    return Either.right(sheet);
  }

  private mustNotBeFullySigned(sheet: ServiceSheetRecord): Either<ErrorData, ServiceSheetRecord> {
    if (sheet.status === 'SIGNED') {
      return Either.left(
        AppErrorFactory.conflict(
          createApplicationContext('signServiceSheet', {
            resourceType: 'ServiceSheet',
            resourceTargetId: sheet.id,
          }),
          APPLICATION_ERROR_MESSAGES.SERVICE_SHEET_ALREADY_SIGNED,
        ),
      );
    }
    return Either.right(sheet);
  }
}
