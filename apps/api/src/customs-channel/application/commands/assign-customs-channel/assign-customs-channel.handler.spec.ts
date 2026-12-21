import { describe, expect, it, vi } from 'vitest';
import { Either } from '@core/types';
import type {
  ContainerChannelState,
  ICustomsChannelRepository,
} from '../../ports/i-customs-channel-repository.interface';
import { AssignCustomsChannelCommand } from './assign-customs-channel.command';
import { AssignCustomsChannelHandler } from './assign-customs-channel.handler';

describe('AssignCustomsChannelHandler (RF-20 — Semáforo Aduanero)', () => {
  const buildHandler = (container?: ContainerChannelState) => {
    const repo: ICustomsChannelRepository = {
      findContainerState: vi.fn<ICustomsChannelRepository['findContainerState']>(async () =>
        Either.right(container),
      ),
      assignChannel: vi.fn<ICustomsChannelRepository['assignChannel']>(
        async (id, channel, nextStatus) =>
          Either.right({
            id,
            siglas: container?.siglas ?? 'MSKU1234567',
            status: nextStatus,
            customsChannel: channel,
            updatedAt: new Date('2026-12-20T00:00:00Z'),
          }),
      ),
      createPositioningBatch: vi.fn<ICustomsChannelRepository['createPositioningBatch']>(),
      listPositioningBatches: vi.fn<ICustomsChannelRepository['listPositioningBatches']>(),
      findPositioningBatchDetail: vi.fn<ICustomsChannelRepository['findPositioningBatchDetail']>(),
    };
    return new AssignCustomsChannelHandler(repo);
  };

  it('pasa contenedor a IN_INSPECTION cuando el semáforo es RED o YELLOW', async () => {
    const handler = buildHandler({
      id: 'c-1',
      siglas: 'MSKU1234567',
      status: 'IN_YARD',
      customsChannel: null,
      updatedAt: new Date(),
    });

    const res = await handler.execute(
      new AssignCustomsChannelCommand({ containerId: 'c-1', channel: 'RED' }),
    );

    expect(res.isRight()).toBe(true);
    expect(res.getRight().status).toBe('IN_INSPECTION');
    expect(res.getRight().customsChannel).toBe('RED');
  });

  it('rechaza con CONTAINER_LEGAL_ABANDONMENT si el contenedor está en abandono legal', async () => {
    const handler = buildHandler({
      id: 'c-2',
      siglas: 'MSKU9999999',
      status: 'LEGAL_ABANDONMENT',
      customsChannel: null,
      updatedAt: new Date(),
    });

    const res = await handler.execute(
      new AssignCustomsChannelCommand({ containerId: 'c-2', channel: 'GREEN' }),
    );

    expect(res.isLeft()).toBe(true);
    expect(res.getLeft().code).toBe('CONTAINER_LEGAL_ABANDONMENT');
  });
});
