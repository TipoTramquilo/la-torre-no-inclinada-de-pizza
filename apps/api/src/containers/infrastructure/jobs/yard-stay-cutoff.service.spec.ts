import { describe, expect, it, vi } from 'vitest';
import { Either } from '@core/types';
import type { IAuditLogRepository } from '@core/application/aspects/audit/audit-log.repository.port';
import type { IIdGenerator } from '@core/application/ports/i-id-generator.interface';
import type { IContainerRepository } from '../../application/ports/i-container-repository.interface';
import { YardStayCutoffService } from './yard-stay-cutoff.service';

describe('YardStayCutoffService (RF-12 alerta >21d y RF-13 Abandono Legal >35d)', () => {
  it('registra auditoría SYSTEM para alertas >21 días y transiciones >35 días', async () => {
    const auditRecordMock = vi.fn<IAuditLogRepository['record']>(async () =>
      Either.right(undefined),
    );
    const repo: IContainerRepository = {
      create: vi.fn<IContainerRepository['create']>(),
      findById: vi.fn<IContainerRepository['findById']>(),
      findAll: vi.fn<IContainerRepository['findAll']>(),
      receiveInYard: vi.fn<IContainerRepository['receiveInYard']>(),
      confirmBolipuertosPayment: vi.fn<IContainerRepository['confirmBolipuertosPayment']>(),
      registerSiduneaRelocation: vi.fn<IContainerRepository['registerSiduneaRelocation']>(),
      hasSettledPreliquidation: vi.fn<IContainerRepository['hasSettledPreliquidation']>(),
      issueExitPass: vi.fn<IContainerRepository['issueExitPass']>(),
      withdrawContainer: vi.fn<IContainerRepository['withdrawContainer']>(),
      cancelContainer: vi.fn<IContainerRepository['cancelContainer']>(),
      markOver21DaysAlerted: vi.fn<IContainerRepository['markOver21DaysAlerted']>(async () =>
        Either.right(['container-21d']),
      ),
      markOver35DaysAsLegalAbandonment: vi.fn<
        IContainerRepository['markOver35DaysAsLegalAbandonment']
      >(async () => Either.right(['container-35d'])),
      reassignExpediente: vi.fn<IContainerRepository['reassignExpediente']>(),
      getAccruedChargesData: vi.fn<IContainerRepository['getAccruedChargesData']>(),
    };

    const auditRepo: IAuditLogRepository = {
      record: auditRecordMock,
    };

    let counter = 0;
    const idGen: IIdGenerator<string> = {
      generateId: vi.fn<() => string>(() => `01950000-0000-7000-8000-00000000090${++counter}`),
    };

    const service = new YardStayCutoffService(repo, auditRepo, idGen);
    await service.runDailyLegalAbandonmentCutoff();

    expect(auditRecordMock).toHaveBeenCalledTimes(2);
    expect(auditRecordMock.mock.calls[0][0].action).toBe('CONTAINER_OVER_FREE_DAYS_ALERT');
    expect(auditRecordMock.mock.calls[0][0].resourceId).toBe('container-21d');
    expect(auditRecordMock.mock.calls[1][0].action).toBe('CONTAINER_MARKED_LEGAL_ABANDONMENT');
    expect(auditRecordMock.mock.calls[1][0].resourceId).toBe('container-35d');
  });
});
