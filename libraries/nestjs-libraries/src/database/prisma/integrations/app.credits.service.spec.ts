import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => new Map<string, string>());
vi.mock('@gitroom/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: {
    get: async (key: string) => store.get(key) ?? null,
    del: async (key: string) => store.delete(key),
    set: async (key: string, value: string, ...rest: any[]) => {
      if (rest.includes('NX') && store.has(key)) {
        return null;
      }
      store.set(key, value);
      return 'OK';
    },
  },
}));

import { AppCreditsService } from '@gitroom/nestjs-libraries/database/prisma/integrations/app.credits.service';

describe('Prepaid credits', () => {
  let balance: number | undefined;
  const provider = {
    identifier: 'x',
    name: 'X',
    prepaidCredits: true,
    usageNeedsLogin: () => true,
    appUsage: vi.fn(async () => [{ label: 'Credits', value: '', balance }]),
  };
  const channel = { id: 'channel', token: 'old', tokenExpiration: new Date(0) };
  const refresh = vi.fn(async () => ({ accessToken: 'new' }));
  const notifyUsers = vi.fn(async (..._: any[]) => undefined);
  const service = new AppCreditsService(
    { getPrepaidProviders: () => [provider] } as any,
    {
      getLatestLogins: async () => [{ organizationId: 'org', id: 'channel' }],
      getIntegrationById: async () => channel,
    } as any,
    { refresh } as any,
    {
      getCreditLimits: async () => ({ x: 8 }),
      getInstanceAdmins: async () => [
        {
          organizationId: 'org',
          user: { id: 'admin', email: 'a@b.c', sendFailureEmails: true },
        },
      ],
    } as any,
    { notifyUsers } as any
  );
  const check = async (left?: number) => {
    balance = left;
    store.delete('app-credits:check');
    notifyUsers.mockClear();
    await service.checkBalances();
    return notifyUsers.mock.calls.map((call) => call[2]);
  };

  beforeEach(() => store.clear());

  it('tells the admins once when it is low and once when it is empty', async () => {
    expect(await check(20)).toEqual([]);
    expect(await check(7.5)).toEqual(['X credits are running low']);
    expect(await check(6)).toEqual([]);
    expect(await check(0)).toEqual(['X credits have run out']);
    expect(await check(0)).toEqual([]);
    expect(await check(20)).toEqual([]);
    expect(await check(3)).toEqual(['X credits are running low']);
    expect(await check(undefined)).toEqual([]);
  });

  it('tells them later when nobody could be told', async () => {
    notifyUsers.mockRejectedValueOnce(new Error('down'));
    balance = 2;
    await service.checkBalances();
    expect(await check(2)).toEqual(['X credits are running low']);
    expect(await check(2)).toEqual([]);
  });

  it('reads with a renewed login of a channel', async () => {
    await check(20);
    // quiet: never marks the channel to be reconnected
    expect(refresh).toHaveBeenCalledWith(channel, '', true);
    expect(provider.appUsage).toHaveBeenLastCalledWith(
      expect.objectContaining({ token: 'new' })
    );
  });

  it('knows an empty balance until it is topped up', async () => {
    expect(await service.getEmptyBalances()).toEqual([]);
    await check(0);
    balance = 10;
    expect(await service.getEmptyBalances()).toEqual(['x']);
    await vi.waitFor(async () =>
      expect(await service.getEmptyBalances()).toEqual([])
    );
  });
});
