import { beforeEach, describe, expect, it, vi } from 'vitest';

const redis = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }));
vi.mock('@gitroom/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: redis,
}));

import dayjs from 'dayjs';
import { IntegrationService } from '@gitroom/nestjs-libraries/database/prisma/integrations/integration.service';
import {
  BadBody,
  NotEnoughScopes,
  RefreshToken,
} from '@gitroom/nestjs-libraries/integrations/social.abstract';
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

describe('Analytics a platform refuses', () => {
  const channel = {
    id: 'channel-1',
    name: 'Acme',
    type: 'social',
    providerIdentifier: 'youtube',
    tokenExpiration: dayjs().add(1, 'day').toDate(),
  };
  const org = { id: 'org' } as any;
  const setup = (analytics: any, extra: Record<string, any> = {}) => {
    const log = { record: vi.fn(async (_: any): Promise<void> => undefined) };
    const refresh = vi.fn(async () => ({ accessToken: 'new' }));
    const service = new IntegrationService(
      {} as any,
      {} as any,
      { getSocialIntegration: () => ({ analytics, ...extra }) } as any,
      {} as any,
      { refresh } as any,
      {} as any,
      {} as any,
      log as any
    );
    vi.spyOn(service, 'getIntegrationById').mockImplementation(
      async () => ({ ...channel } as any)
    );
    return { service, log, refresh };
  };

  beforeEach(() => {
    redis.get.mockReset().mockResolvedValue(null);
    redis.set.mockReset().mockResolvedValue('OK');
  });

  it('gives the reason, logs it without tokens and does not cache it', async () => {
    const { service, log } = setup(async () => {
      throw new BadBody(
        'youtube',
        '{"access_token":"secret-1","code":403}',
        '{}',
        'The API is turned off, see https://x.test/?access_token=secret-2'
      );
    });
    const { analytics, problem } = await service.loadAnalytics(
      org,
      'channel-1',
      '30'
    );
    expect(analytics).toEqual([]);
    expect(problem?.message).toContain('The API is turned off');
    expect(redis.set).not.toHaveBeenCalled();
    const logged = log.record.mock.calls[0][0];
    expect(logged).toMatchObject({
      source: 'integration',
      platform: 'youtube',
      organizationId: 'org',
    });
    expect(JSON.stringify(logged)).not.toContain('secret-');
    expect(logged.extra.response).toContain('"code":403');
    // the public API keeps its list
    expect(await service.checkAnalytics(org, 'channel-1', '30')).toEqual([]);
  });

  it('compares the same number of days, the ones right before', async () => {
    const day = (back: number) =>
      dayjs().subtract(back, 'day').format('YYYY-MM-DD');
    const views = (from: number, to: number, total: number) => ({
      label: 'Views',
      aggregation: 'sum',
      data: Array.from({ length: from - to + 1 }, (_, i) => ({
        total: String(total),
        date: day(from - i),
      })),
    });
    // the newest numbers are 3 days old
    const analytics = vi.fn(
      async (id: string, token: string, days: number, offset = 0) =>
        // the platform leaves out the last day of a window
        offset
          ? [views(offset + 1 + days, offset + 2, 10)]
          : [views(9, 3, 20)]
    );
    const { service } = setup(analytics, {
      analyticsPreviousPeriod: true,
      analyticsDays: () => [7],
    });
    const { analytics: loaded } = await service.loadAnalytics(
      org,
      'channel-1',
      '7'
    );
    expect(analytics.mock.calls[1].slice(2)).toEqual([8, 8]);
    expect(loaded[0]).toMatchObject({
      total: '140',
      previous: { total: '70', from: day(16), to: day(10) },
    });

    // on time, but the platform gives a day less: only as many are compared
    analytics.mockImplementation(async (id, token, days, offset = 0) =>
      offset ? [views(15, 8, 10)] : [views(7, 2, 20)]
    );
    const [metric] = (await service.loadAnalytics(org, 'channel-1', '7'))
      .analytics;
    expect(metric.previous).toEqual({ total: '60', from: day(13), to: day(8) });
  });

  it('asks for a reconnect when a permission is missing', async () => {
    const { service } = setup(async () => {
      throw new NotEnoughScopes('A permission is missing');
    });
    expect(
      (await service.loadAnalytics(org, 'channel-1', '30')).problem
    ).toEqual({ message: 'A permission is missing', reconnect: true });
  });

  it('refreshes a refused login once, not for ever', async () => {
    const analytics = vi.fn(async () => {
      throw new RefreshToken('youtube', '{}', '{}');
    });
    const { service, refresh } = setup(analytics);
    expect(
      (await service.loadAnalytics(org, 'channel-1', '30')).problem?.reconnect
    ).toBe(true);
    expect(analytics).toHaveBeenCalledTimes(2);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('keeps a programming error out of the page', async () => {
    const { service, log } = setup(async () => {
      throw new TypeError('elements is not iterable');
    });
    expect(await service.loadAnalytics(org, 'channel-1', '30')).toEqual({
      analytics: [],
      problem: {},
    });
    expect(log.record.mock.calls[0][0].message).toContain('not iterable');
  });

  it('shows the last numbers of a platform with few calls a day', async () => {
    redis.get.mockImplementation(async (key: string) =>
      key.startsWith('integration-last:') ? '[{"label":"Views"}]' : null
    );
    const { service } = setup(
      async () => {
        throw new BadBody('linkedin', '{}', '{}', 'Limit reached');
      },
      { analyticsCacheSeconds: 60 }
    );
    expect(await service.loadAnalytics(org, 'channel-1', '30')).toEqual({
      analytics: [{ label: 'Views' }],
    });
  });
});
