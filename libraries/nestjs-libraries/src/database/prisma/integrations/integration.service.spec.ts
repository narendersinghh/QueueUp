import { beforeEach, describe, expect, it, vi } from 'vitest';

const redis = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@gitroom/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: redis,
}));

import dayjs from 'dayjs';
import { IntegrationService } from '@gitroom/nestjs-libraries/database/prisma/integrations/integration.service';
import { IntegrationManager } from '@gitroom/nestjs-libraries/integrations/integration.manager';

// A connect left in the account / page picker (abandoned after the login)
const pending = (overrides: Record<string, any> = {}) => {
  const createdAt = dayjs().subtract(2, 'hours').toDate();
  return {
    id: 'channel-1',
    providerIdentifier: 'facebook',
    inBetweenSteps: true,
    internalId: 'login-1',
    rootInternalId: 'login-1',
    createdAt,
    updatedAt: createdAt,
    ...overrides,
  };
};

describe('Cleanup of abandoned connects', () => {
  const repository = { removePendingConnect: vi.fn() };
  const service = new IntegrationService(
    repository as any,
    {} as any,
    new IntegrationManager(),
    {} as any,
    {} as any,
    {} as any,
    {} as any
  );

  beforeEach(() => {
    repository.removePendingConnect.mockReset().mockResolvedValue(true);
    redis.get.mockReset().mockResolvedValue(null);
  });

  it('removes a connect left in the picker for more than an hour', async () => {
    const integration = pending();
    const list = await service.withoutAbandonedConnects('org', [integration]);
    expect(list).toEqual([]);
    expect(repository.removePendingConnect).toHaveBeenCalledWith(
      'org',
      'channel-1',
      'login-1',
      integration.updatedAt
    );
  });

  it('keeps a connect that can still be finished (under an hour)', async () => {
    const recent = dayjs().subtract(10, 'minutes').toDate();
    const integration = pending({ createdAt: recent, updatedAt: recent });
    expect(
      await service.withoutAbandonedConnects('org', [integration])
    ).toEqual([integration]);
    expect(repository.removePendingConnect).not.toHaveBeenCalled();
  });

  it('keeps a channel whose page was picked (its id is no longer the login id)', async () => {
    const integration = pending({ internalId: 'page-1', inBetweenSteps: true });
    expect(
      await service.withoutAbandonedConnects('org', [integration])
    ).toEqual([integration]);
    expect(repository.removePendingConnect).not.toHaveBeenCalled();
  });

  it('keeps an old channel a new connect went through again', async () => {
    const integration = pending({
      createdAt: dayjs().subtract(30, 'days').toDate(),
      updatedAt: dayjs().subtract(2, 'hours').toDate(),
    });
    expect(
      await service.withoutAbandonedConnects('org', [integration])
    ).toEqual([integration]);
  });

  it('keeps finished channels and platforms without a picker', async () => {
    const finished = pending({ inBetweenSteps: false });
    const noPicker = pending({ id: 'channel-2', providerIdentifier: 'x' });
    expect(
      await service.withoutAbandonedConnects('org', [finished, noPicker])
    ).toEqual([finished, noPicker]);
    expect(repository.removePendingConnect).not.toHaveBeenCalled();
  });

  it("keeps a client's invite-link connect open", async () => {
    redis.get.mockResolvedValue('customer-1');
    const integration = pending();
    expect(
      await service.withoutAbandonedConnects('org', [integration])
    ).toEqual([integration]);
    expect(repository.removePendingConnect).not.toHaveBeenCalled();
  });

  it('shows the list anyway when removing fails', async () => {
    repository.removePendingConnect.mockRejectedValue(new Error('db down'));
    redis.get.mockRejectedValue(new Error('redis down'));
    const integration = pending();
    expect(
      await service.withoutAbandonedConnects('org', [integration])
    ).toEqual([integration]);
  });

  it('keeps the channel when the row changed meanwhile (nothing removed)', async () => {
    repository.removePendingConnect.mockResolvedValue(false);
    const integration = pending();
    expect(
      await service.withoutAbandonedConnects('org', [integration])
    ).toEqual([integration]);
  });
});
