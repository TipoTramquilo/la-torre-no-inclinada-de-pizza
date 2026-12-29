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
  SyncServiceSheetItemInput,
} from '../../ports/i-yard-services-repository.interface';
import {
  toServiceSheetReadModel,
  type CreateServiceSheetResponse,
} from '../../dtos/queries/service-sheet.read-model.dto';
import { SyncServiceSheetCommand } from './sync-service-sheet.command';

const CLOSED_CONTAINER_STATUSES = new Set(['WITHDRAWN', 'CANCELLED', 'LEGAL_ABANDONMENT']);

@Injectable()
@Log()
@Authorize(YardStaffOrOperationsAuthorizer)
@Audit<SyncServiceSheetCommand>({
  action: 'SERVICE_SHEET_SYNCED',
  resourceType: 'ServiceSheet',
  resourceIdFrom: (cmd) => cmd.containerId,
  warehouseIdFrom: (cmd) => cmd.warehouseId,
})
@CommandHandler(SyncServiceSheetCommand)
export class SyncServiceSheetHandler implements ICommandHandler<
  SyncServiceSheetCommand,
  CreateServiceSheetResponse | null
> {
  public constructor(
    @Inject(YARD_SERVICES_TOKENS.REPOSITORY)
    private readonly repository: IYardServicesRepository,
    @Inject(APPLICATION_CORE_TOKENS.UTILS.ID_GENERATOR)
    private readonly idGenerator: IIdGenerator<string>,
  ) {}

  public async execute(
    command: SyncServiceSheetCommand,
  ): Promise<Either<ErrorData, CreateServiceSheetResponse | null>> {
    const statusRes = await this.repository.findContainerStatus(command.containerId);
    if (statusRes.isLeft()) return Either.left(statusRes.getLeft());
    const containerStatus = statusRes.getRight();
    if (!containerStatus) {
      return Either.left(
        AppErrorFactory.notFound(
          createApplicationContext('syncServiceSheet', {
            resourceType: 'Container',
            resourceTargetId: command.containerId,
          }),
          APPLICATION_ERROR_MESSAGES.CONTAINER_NOT_FOUND,
        ),
      );
    }
    if (CLOSED_CONTAINER_STATUSES.has(containerStatus)) {
      return Either.left(
        AppErrorFactory.conflict(
          createApplicationContext('syncServiceSheet', {
            resourceType: 'Container',
            resourceTargetId: command.containerId,
          }),
          APPLICATION_ERROR_MESSAGES.SERVICE_SHEET_CONTAINER_CLOSED,
        ),
      );
    }

    const items: SyncServiceSheetItemInput[] = [];

    if (command.catalogServiceIds.length > 0) {
      const catalogRes = await this.repository.listCatalogItems(command.warehouseId, false);
      if (catalogRes.isLeft()) return Either.left(catalogRes.getLeft());
      const catalogById = new Map(catalogRes.getRight().map((c) => [c.id, c]));

      for (const catalogServiceId of command.catalogServiceIds) {
        const svc = catalogById.get(catalogServiceId);
        if (!svc) {
          return Either.left(
            AppErrorFactory.notFound(
              createApplicationContext('syncServiceSheet', {
                resourceType: 'YardServiceCatalog',
                resourceTargetId: catalogServiceId,
              }),
              APPLICATION_ERROR_MESSAGES.YARD_SERVICE_CATALOG_NOT_FOUND,
            ),
          );
        }
        items.push({
          itemId: this.idGenerator.generateId(),
          catalogServiceId: svc.id,
          serviceName: svc.name,
          providerType: svc.providerType,
          providerName: svc.defaultProviderName,
          unitPriceUsd: svc.priceUsd,
        });
      }
    }

    const synced = await this.repository.syncServiceSheet({
      id: this.idGenerator.generateId(),
      warehouseId: command.warehouseId,
      containerId: command.containerId,
      items,
    });

    if (synced.isLeft()) {
      const err = synced.getLeft();
      if (err.code === 'FOREIGN_KEY_CONSTRAINT') {
        return Either.left(
          AppErrorFactory.notFound(
            createApplicationContext('syncServiceSheet', {
              resourceType: 'Container',
              resourceTargetId: command.containerId,
            }),
            APPLICATION_ERROR_MESSAGES.CONTAINER_NOT_FOUND,
          ),
        );
      }
      return Either.left(err);
    }

    const record = synced.getRight();
    return Either.right(record ? toServiceSheetReadModel(record) : null);
  }
}
