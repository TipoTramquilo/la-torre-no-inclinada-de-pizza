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
import { APPLICATION_CORE_TOKENS } from '@core/application/dependency-tokens/core.tokens';
import type { IIdGenerator } from '@core/application/ports/i-id-generator.interface';
import { YardStaffOrOperationsAuthorizer } from '../../../../containers/application/authorizers/container.authorizers';
import { YARD_SERVICES_TOKENS } from '../../dependency-tokens/yard-services.tokens';
import type {
  IYardServicesRepository,
  YardServiceCatalogRecord,
} from '../../ports/i-yard-services-repository.interface';
import {
  toServiceSheetReadModel,
  type CreateServiceSheetResponse,
} from '../../dtos/queries/service-sheet.read-model.dto';
import { CreateServiceSheetCommand } from './create-service-sheet.command';

@Injectable()
@Log()
@Authorize(YardStaffOrOperationsAuthorizer)
@Audit<CreateServiceSheetCommand>({
  action: 'SERVICE_SHEET_CREATED',
  resourceType: 'ServiceSheet',
  resourceIdFrom: (cmd) => cmd.containerId,
  warehouseIdFrom: (cmd) => cmd.warehouseId,
})
@CommandHandler(CreateServiceSheetCommand)
export class CreateServiceSheetHandler implements ICommandHandler<
  CreateServiceSheetCommand,
  CreateServiceSheetResponse
> {
  public constructor(
    @Inject(YARD_SERVICES_TOKENS.REPOSITORY)
    private readonly repository: IYardServicesRepository,
    @Inject(APPLICATION_CORE_TOKENS.UTILS.ID_GENERATOR)
    private readonly idGenerator: IIdGenerator<string>,
  ) {}

  public async execute(
    command: CreateServiceSheetCommand,
  ): Promise<Either<ErrorData, CreateServiceSheetResponse>> {
    const catalogResult = await this.repository.findCatalogItemById(command.catalogServiceId);
    if (catalogResult.isLeft()) return Either.left(catalogResult.getLeft());

    const catalogItem = catalogResult.getRight();
    if (!catalogItem) {
      return Either.left(
        AppErrorFactory.notFound(
          createApplicationContext('createServiceSheet', {
            resourceType: 'YardServiceCatalog',
            resourceTargetId: command.catalogServiceId,
          }),
          APPLICATION_ERROR_MESSAGES.YARD_SERVICE_CATALOG_NOT_FOUND,
        ),
      );
    }

    const activeCheck = this.mustBeActiveCatalogItem(catalogItem);
    if (activeCheck.isLeft()) return Either.left(activeCheck.getLeft());

    const warehouseCheck = this.mustMatchWarehouse(catalogItem, command.warehouseId);
    if (warehouseCheck.isLeft()) return Either.left(warehouseCheck.getLeft());

    const saved = await this.repository.createServiceSheet({
      id: this.idGenerator.generateId(),
      itemId: this.idGenerator.generateId(),
      warehouseId: command.warehouseId,
      containerId: command.containerId,
      catalogServiceId: catalogItem.id,
      serviceName: catalogItem.name,
      providerType: catalogItem.providerType,
      providerName: catalogItem.defaultProviderName,
      quantity: command.quantity,
      unitPriceUsd: catalogItem.priceUsd,
    });

    if (saved.isLeft()) {
      const err = saved.getLeft();
      if (err.code === 'FOREIGN_KEY_CONSTRAINT') {
        return Either.left(
          AppErrorFactory.notFound(
            createApplicationContext('createServiceSheet', {
              resourceType: 'Container',
              resourceTargetId: command.containerId,
            }),
            APPLICATION_ERROR_MESSAGES.CONTAINER_NOT_FOUND,
          ),
        );
      }
      return Either.left(err);
    }

    return Either.right(toServiceSheetReadModel(saved.getRight()));
  }

  private mustBeActiveCatalogItem(
    item: YardServiceCatalogRecord,
  ): Either<ErrorData, YardServiceCatalogRecord> {
    if (!item.isActive) {
      return Either.left(
        AppErrorFactory.conflict(
          createApplicationContext('createServiceSheet', {
            resourceType: 'YardServiceCatalog',
            resourceTargetId: item.id,
          }),
          APPLICATION_ERROR_MESSAGES.YARD_SERVICE_CATALOG_INACTIVE,
        ),
      );
    }
    return Either.right(item);
  }

  private mustMatchWarehouse(
    item: YardServiceCatalogRecord,
    warehouseId: string,
  ): Either<ErrorData, YardServiceCatalogRecord> {
    if (item.warehouseId !== warehouseId) {
      return Either.left(
        AppErrorFactory.conflict(
          createApplicationContext('createServiceSheet', {
            resourceType: 'YardServiceCatalog',
            resourceTargetId: item.id,
          }),
          APPLICATION_ERROR_MESSAGES.YARD_SERVICE_CATALOG_WAREHOUSE_MISMATCH,
        ),
      );
    }
    return Either.right(item);
  }
}
