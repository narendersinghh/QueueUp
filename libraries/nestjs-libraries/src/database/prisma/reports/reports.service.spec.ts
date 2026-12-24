import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@gitroom/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: { get: vi.fn(), set: vi.fn(), del: vi.fn() },
}));
vi.mock('@gitroom/nestjs-libraries/upload/upload.factory', () => ({
  UploadFactory: { createStorage: () => ({}) },
}));

import { ReportsService } from '@gitroom/nestjs-libraries/database/prisma/reports/reports.service';

const org = { id: 'org', name: 'Agency' } as any;

const setup = (
  loaded: (days: number, offset: number) => any,
  provider: any = {},
  channel: any = {}
) => {
  const loadAnalytics = vi.fn(
    async (_org: any, _id: string, days: string, _f: boolean, offset: number) =>
      loaded(Number(days), offset)
  );
  const service = new ReportsService(
    {} as any,
    {
      getIntegrationById: async () => ({
        id: 'channel',
        providerIdentifier: 'platform',
        ...channel,
      }),
      loadAnalytics,
    } as any,
    {
      getSocialIntegration: () => ({
        analytics: () => [],
        analyticsDays: () => [7, 30],
        ...provider,
      }),
    } as any
  );
  const results = (month: string, paid?: string) =>
    service.getChannelResults(org, 'channel', { month, paid });
  return { results, loadAnalytics };
};

const days = (from: string, count: number, total: number) =>
  Array.from({ length: count }, (_, index) => ({
    total: String(total),
    date: new Date(Date.parse(from) + index * 86400000)
      .toISOString()
      .slice(0, 10),
  }));

describe('the results of a channel in the client report', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-24T10:00:00Z') });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('counts only the days of the month', async () => {
    const { results, loadAnalytics } = setup(() => ({
      analytics: [
        {
          label: 'Page Impressions',
          kind: 'reach',
          aggregation: 'average',
          data: [
            { total: '9000', date: '2026-10-31' },
            ...days('2026-11-01', 30, 100.4),
            { total: '9000', date: '2026-12-01' },
          ],
        },
        { label: 'Likes', kind: 'engagement', data: days('2026-11-01', 30, 2) },
        { label: 'Shares', kind: 'engagement', data: days('2026-11-01', 30, 1) },
        { label: 'Gained', kind: 'newFollowers', data: days('2026-11-01', 30, 3) },
        { label: 'Lost', kind: 'lostFollowers', data: days('2026-11-01', 30, 1) },
        { label: 'Other', data: days('2026-11-01', 30, 7) },
      ],
    }));
    expect(await results('2026-11')).toEqual({
      status: 'ok',
      reach: { total: 100, labels: ['Page Impressions'], perDay: true },
      engagement: { total: 90, labels: ['Likes', 'Shares'] },
      followers: { total: 60, labels: ['Gained', 'Lost'] },
    });
    // 30 November is 24 days ago
    expect(loadAnalytics.mock.calls[0].slice(2)).toEqual(['31', false, 23]);
  });

  it('asks totals of a window for exactly the month, in parts', async () => {
    const { results, loadAnalytics } = setup(
      (count) => ({
        analytics: [
          {
            label: 'Views',
            kind: 'views',
            total: String(count),
            data: [{ total: count, date: '2026-10-31' }],
          },
        ],
      }),
      { analyticsPeriodTotals: 30 }
    );
    expect((await results('2026-10')).reach).toEqual({
      total: 31,
      labels: ['Views'],
    });
    expect(loadAnalytics.mock.calls.map((p) => [p[2], p[4]])).toEqual([
      ['30', 54],
      ['1', 53],
    ]);
  });

  it('does not count the day before twice on the 31st', async () => {
    vi.setSystemTime(new Date('2026-12-31T10:00:00Z'));
    const { results, loadAnalytics } = setup(
      (count) => ({
        analytics: [
          {
            label: 'Views',
            kind: 'views',
            total: String(count),
            data: [{ total: count, date: '2026-12-31' }],
          },
        ],
      }),
      { analyticsPeriodTotals: 30 }
    );
    expect((await results('2026-12')).reach?.total).toBe(30);
    expect(loadAnalytics.mock.calls.map((p) => [p[2], p[4]])).toEqual([
      ['30', 0],
    ]);
  });

  it('tells when the platform only has a part of the month', async () => {
    const { results } = setup(() => ({
      analytics: [
        {
          label: 'Followers',
          kind: 'newFollowers',
          data: days('2026-11-25', 6, 1),
        },
      ],
    }));
    expect((await results('2026-11')).followers).toEqual({
      total: 6,
      labels: ['Followers'],
      from: '2026-11-25',
      to: '2026-11-30',
    });
  });

  it('marks a number of today, never as one of the month', async () => {
    const { results } = setup(() => ({
      analytics: [
        {
          label: 'Followers',
          kind: 'followers',
          aggregation: 'latest',
          total: '500',
          data: [{ total: '500', date: '2026-12-24' }],
        },
      ],
    }));
    expect((await results('2026-11')).followers).toEqual({
      total: 500,
      labels: ['Followers'],
      now: true,
    });
  });

  it('reads a platform that charges only when someone asked', async () => {
    const { results, loadAnalytics } = setup(() => ({ analytics: [] }), {
      paidAnalytics: true,
    });
    expect(await results('2026-11')).toEqual({ status: 'paid' });
    expect(loadAnalytics).not.toHaveBeenCalled();
    expect(await results('2026-11', 'true')).toEqual({ status: 'none' });
    expect(loadAnalytics).toHaveBeenCalled();
  });

  it('says why there are no numbers', async () => {
    const none = () => ({ analytics: [] as any[] });
    expect(
      await setup(none, { analyticsDays: () => [] }).results('2026-11')
    ).toEqual({ status: 'unsupported' });
    expect(
      await setup(none, {}, { refreshNeeded: true }).results('2026-11')
    ).toEqual({ status: 'disconnected' });
    expect(
      await setup(() => ({ analytics: [], problem: {} })).results('2026-11')
    ).toEqual({ status: 'failed' });
    expect(await setup(none).results('2027-02')).toEqual({ status: 'none' });
  });

  it('gives up on a platform that does not answer', async () => {
    const { results } = setup(() => new Promise(() => {}));
    const answer = results('2026-11');
    await vi.advanceTimersByTimeAsync(30000);
    expect(await answer).toEqual({ status: 'failed' });
  });
});
