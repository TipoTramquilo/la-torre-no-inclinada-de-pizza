import { Inject, Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { AppLogger } from '@core/infrastructure/logger/app-logger';
import { APPLICATION_CORE_TOKENS } from '@core/application/dependency-tokens/core.tokens';
import type { IAuditLogRepository } from '@core/application/aspects/audit/audit-log.repository.port';
import type { IIdGenerator } from '@core/application/ports/i-id-generator.interface';
import { CONTAINERS_TOKENS } from '../../application/dependency-tokens/containers.tokens';
import type { IContainerRepository } from '../../application/ports/i-container-repository.interface';

/**
 * Corte diario de permanencia en patio (RF-13):
 * Marca automáticamente como `LEGAL_ABANDONMENT` los contenedores con >35 días
 * en patio sin nacionalizar y registra trazabilidad ISO 9001 con actor `SYSTEM`.
 */
@Injectable()
export class YardStayCutoffService {
  private readonly logger = new AppLogger('YardStayCutoff');

  public constructor(
    @Inject(CONTAINERS_TOKENS.REPOSITORY)
    private readonly containerRepository: IContainerRepository,
    @Inject(APPLICATION_CORE_TOKENS.AUDIT.REPOSITORY)
    private readonly auditRepository: IAuditLogRepository,
    @Inject(APPLICATION_CORE_TOKENS.UTILS.ID_GENERATOR)
    private readonly idGenerator: IIdGenerator<string>,
  ) {}

  @Cron('15 0 * * *', { timeZone: 'America/Caracas' })
  public async runDailyLegalAbandonmentCutoff(): Promise<void> {
    const result = await this.containerRepository.markOver35DaysAsLegalAbandonment();
    if (result.isLeft()) {
      this.logger.error('Error ejecutando corte diario >35 días (Abandono Legal)', result.getLeft());
      return;
    }

    const transitionedIds = result.getRight();
    if (transitionedIds.length === 0) return;

    this.logger.log(
      `Corte >35 días: ${transitionedIds.length} contenedores pasaron a LEGAL_ABANDONMENT`,
    );

    await Promise.all(
      transitionedIds.map((containerId) =>
        this.auditRepository.record({
          id: this.idGenerator.generateId(),
          occurredAt: new Date(),
          warehouseId: null,
          actorType: 'SYSTEM',
          actorId: null,
          actorRole: null,
          action: 'CONTAINER_MARKED_LEGAL_ABANDONMENT',
          resourceType: 'Container',
          resourceId: containerId,
          outcome: 'SUCCESS',
          errorCode: null,
          correlationId: 'worker-daily-cutoff',
          payload: { reason: 'OVER_35_DAYS_IN_YARD' },
        }),
      ),
    );
  }
}
