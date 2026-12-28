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
import { AdminOrManagementAuthorizer } from '../../../../auth/application/authorizers/admin-or-management.authorizer';
import { YARD_SERVICES_TOKENS } from '../../dependency-tokens/yard-services.tokens';
import type { IYardServicesRepository } from '../../ports/i-yard-services-repository.interface';
import { DeleteYardServiceCatalogItemCommand } from './delete-catalog-item.command';

@Injectable()
@Log()
@Authorize(AdminOrManagementAuthorizer)
@Audit<DeleteYardServiceCatalogItemCommand>({
  action: 'YARD_SERVICE_CATALOG_DELETED',
  resourceType: 'YardServiceCatalog',
  resourceIdFrom: (cmd) => cmd.id,
})
@CommandHandler(DeleteYardServiceCatalogItemCommand)
export class DeleteYardServiceCatalogItemHandler implements ICommandHandler<
  DeleteYardServiceCatalogItemCommand,
  void
> {
  public constructor(
    @Inject(YARD_SERVICES_TOKENS.REPOSITORY)
    private readonly repository: IYardServicesRepository,
  ) {}

  public async execute(
    command: DeleteYardServiceCatalogItemCommand,
  ): Promise<Either<ErrorData, void>> {
    const deleted = await this.repository.softDeleteCatalogItem(command.id);
    if (deleted.isLeft()) return Either.left(deleted.getLeft());

    if (!deleted.getRight()) {
      return Either.left(
        AppErrorFactory.notFound(
          createApplicationContext('deleteYardServiceCatalogItem', {
            resourceType: 'YardServiceCatalog',
            resourceTargetId: command.id,
          }),
          APPLICATION_ERROR_MESSAGES.YARD_SERVICE_CATALOG_NOT_FOUND,
        ),
      );
    }

    return Either.right(undefined);
  }
}
