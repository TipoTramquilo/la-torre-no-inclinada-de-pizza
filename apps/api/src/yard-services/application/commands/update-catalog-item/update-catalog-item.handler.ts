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
import type { YardServiceCatalogItemContract } from '@almacen/contracts';
import { AdminOrManagementAuthorizer } from '../../../../auth/application/authorizers/admin-or-management.authorizer';
import { YARD_SERVICES_TOKENS } from '../../dependency-tokens/yard-services.tokens';
import type { IYardServicesRepository } from '../../ports/i-yard-services-repository.interface';
import { UpdateYardServiceCatalogItemCommand } from './update-catalog-item.command';

@Injectable()
@Log()
@Authorize(AdminOrManagementAuthorizer)
@Audit<UpdateYardServiceCatalogItemCommand>({
  action: 'YARD_SERVICE_CATALOG_UPDATED',
  resourceType: 'YardServiceCatalog',
  resourceIdFrom: (cmd) => cmd.id,
})
@CommandHandler(UpdateYardServiceCatalogItemCommand)
export class UpdateYardServiceCatalogItemHandler implements ICommandHandler<
  UpdateYardServiceCatalogItemCommand,
  YardServiceCatalogItemContract
> {
  public constructor(
    @Inject(YARD_SERVICES_TOKENS.REPOSITORY)
    private readonly repository: IYardServicesRepository,
  ) {}

  public async execute(
    command: UpdateYardServiceCatalogItemCommand,
  ): Promise<Either<ErrorData, YardServiceCatalogItemContract>> {
    const updated = await this.repository.updateCatalogItem({
      id: command.id,
      code: command.code,
      name: command.name,
      providerType: command.providerType,
      defaultProviderName: command.defaultProviderName,
      priceUsd: command.priceUsd,
      isActive: command.isActive,
    });
    if (updated.isLeft()) {
      const err = updated.getLeft();
      if (err.code === 'DUPLICATE_RESOURCE_CONSTRAINT' && command.code) {
        return Either.left(
          AppErrorFactory.conflict(
            createApplicationContext('updateYardServiceCatalogItem', {
              resourceType: 'YardServiceCatalog',
              resourceTargetId: command.code,
            }),
            APPLICATION_ERROR_MESSAGES.YARD_SERVICE_CATALOG_ALREADY_EXISTS(command.code),
          ),
        );
      }
      return Either.left(err);
    }

    const r = updated.getRight();
    if (!r) {
      return Either.left(
        AppErrorFactory.notFound(
          createApplicationContext('updateYardServiceCatalogItem', {
            resourceType: 'YardServiceCatalog',
            resourceTargetId: command.id,
          }),
          APPLICATION_ERROR_MESSAGES.YARD_SERVICE_CATALOG_NOT_FOUND,
        ),
      );
    }

    return Either.right({
      id: r.id,
      warehouseId: r.warehouseId,
      code: r.code,
      name: r.name,
      providerType: r.providerType,
      defaultProviderName: r.defaultProviderName,
      priceUsd: r.priceUsd,
      isActive: r.isActive,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    });
  }
}
