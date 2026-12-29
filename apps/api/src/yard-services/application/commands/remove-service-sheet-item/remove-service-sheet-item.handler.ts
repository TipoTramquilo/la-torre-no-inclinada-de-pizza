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
import type { IYardServicesRepository } from '../../ports/i-yard-services-repository.interface';
import { RemoveServiceSheetItemCommand } from './remove-service-sheet-item.command';

@Injectable()
@Log()
@Authorize(YardStaffOrOperationsAuthorizer)
@Audit<RemoveServiceSheetItemCommand>({
  action: 'SERVICE_SHEET_ITEM_REMOVED',
  resourceType: 'ServiceSheet',
  resourceIdFrom: (cmd) => cmd.sheetId,
})
@CommandHandler(RemoveServiceSheetItemCommand)
export class RemoveServiceSheetItemHandler implements ICommandHandler<
  RemoveServiceSheetItemCommand,
  void
> {
  public constructor(
    @Inject(YARD_SERVICES_TOKENS.REPOSITORY)
    private readonly repository: IYardServicesRepository,
  ) {}

  public async execute(command: RemoveServiceSheetItemCommand): Promise<Either<ErrorData, void>> {
    const found = await this.repository.findServiceSheetById(command.sheetId);
    if (found.isLeft()) return Either.left(found.getLeft());

    const sheet = found.getRight();
    if (!sheet) {
      return Either.left(
        AppErrorFactory.notFound(
          createApplicationContext('removeServiceSheetItem', {
            resourceType: 'ServiceSheet',
            resourceTargetId: command.sheetId,
          }),
          APPLICATION_ERROR_MESSAGES.SERVICE_SHEET_NOT_FOUND,
        ),
      );
    }

    if (sheet.status === 'SIGNED') {
      return Either.left(
        AppErrorFactory.conflict(
          createApplicationContext('removeServiceSheetItem', {
            resourceType: 'ServiceSheet',
            resourceTargetId: command.sheetId,
          }),
          APPLICATION_ERROR_MESSAGES.SERVICE_SHEET_ALREADY_SIGNED,
        ),
      );
    }

    const removed = await this.repository.removeServiceSheetItem(
      command.sheetId,
      command.catalogServiceId,
    );
    if (removed.isLeft()) return Either.left(removed.getLeft());

    return Either.right(undefined);
  }
}
