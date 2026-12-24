import { beforeEach, describe, expect, it, vi } from 'vitest';
import dayjs from 'dayjs';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

const api = vi.hoisted(() => ({
  query: vi.fn(),
  list: vi.fn(),
  remove: vi.fn(),
}));
vi.mock('googleapis', () => ({
  google: {
    auth: {
      OAuth2: class {
        setCredentials() {}
      },
    },
    youtube: () => ({ videos: { list: api.list, delete: api.remove } }),
    youtubeAnalytics: () => ({ reports: { query: api.query } }),
    oauth2: () => ({}),
  },
}));

import { YoutubeProvider } from '@gitroom/nestjs-libraries/integrations/social/youtube.provider';
import { YoutubeSettingsDto } from '@gitroom/nestjs-libraries/dtos/posts/providers-settings/youtube.settings.dto';
import {
  BadBody,
  NotEnoughScopes,
  RefreshToken,
} from '@gitroom/nestjs-libraries/integrations/social.abstract';

const refused = (code: number, reason: string, message: string) => ({
  message,
  response: {
    status: code,
    data: { error: { code, message, errors: [{ reason, message }] } },
  },
});
const turnedOff = refused(
  403,
  'accessNotConfigured',
  'YouTube Analytics API has not been used in project 1234 before or it is disabled. Enable it by visiting https://console.developers.google.com/apis/api/youtubeanalytics.googleapis.com/overview?project=1234 then retry.'
);

describe('YouTube', () => {
  const provider = new YoutubeProvider();
  const load = () => provider.analytics('id', 'token', 30);

  beforeEach(() => {
    Object.values(api).forEach((mock) => mock.mockReset());
  });

  it('shows the views of the channel first', async () => {
    api.query.mockResolvedValue({
      data: {
        columnHeaders: [{ name: 'day' }, { name: 'views' }, { name: 'likes' }],
        rows: [
          ['2026-12-01', 10, 1],
          ['2026-12-02', 5, 0],
        ],
      },
    });
    const [views] = await load();
    expect(views).toMatchObject({ label: 'Views', aggregation: 'sum' });
    expect(views.data.map((p) => p.total)).toEqual([10, 5]);
  });

  it('has no metrics when the channel has no days yet', async () => {
    api.query.mockResolvedValue({ data: { columnHeaders: [] } });
    expect(await load()).toEqual([]);
  });

  it('says that the API is turned off and where to turn it on', async () => {
    api.query.mockRejectedValue(turnedOff);
    const error: any = await load().catch((err) => err);
    expect(error).toBeInstanceOf(BadBody);
    expect(error.message).toContain('The YouTube Analytics API is turned off');
    expect(error.message).toContain(
      'https://console.cloud.google.com/apis/library/youtubeanalytics.googleapis.com?project=1234 '
    );
    expect(
      await provider.appUsage({ token: 'token' } as any)
    ).toMatchObject([{ value: 'Turned off', level: 'danger' }]);
  });

  it('loads full periods although the numbers come days late', async () => {
    const day = (back: number) =>
      dayjs().subtract(back, 'day').format('YYYY-MM-DD');
    api.query.mockImplementation(async ({ startDate, endDate }: any) => ({
      data: {
        columnHeaders: [{ name: 'day' }, { name: 'views' }],
        // nothing newer than 3 days ago
        rows: Array.from({ length: 40 }, (_, i) => [day(42 - i), 1]).filter(
          ([date]) => date >= startDate && date <= endDate
        ),
      },
    }));
    const [views] = await provider.analytics('id', 'token', 7);
    expect(views.data).toHaveLength(7);
    expect(views.data[0].date).toBe(day(9));
    expect(views.data[6].date).toBe(day(3));

    const [before] = await provider.analytics('id', 'token', 7, 9);
    expect(before.data[before.data.length - 1].date).toBe(day(10));
    expect(before.data.length).toBeGreaterThanOrEqual(7);
  });

  it('tells a missing permission, an ended login and the quota apart', async () => {
    api.query.mockRejectedValue(
      refused(403, 'insufficientPermissions', 'Insufficient Permission')
    );
    await expect(load()).rejects.toBeInstanceOf(NotEnoughScopes);

    api.query.mockRejectedValue(refused(401, 'authError', 'Invalid'));
    await expect(load()).rejects.toBeInstanceOf(RefreshToken);

    api.query.mockRejectedValue(refused(403, 'quotaExceeded', 'quota'));
    await expect(load()).rejects.toThrow('daily YouTube limit');

    api.query.mockRejectedValue(refused(400, 'badRequest', 'Not supported'));
    await expect(load()).rejects.toThrow('Not supported');
  });

  it('gives the reason for the numbers of a video too', async () => {
    api.list.mockRejectedValue(refused(403, 'quotaExceeded', 'quota'));
    await expect(
      provider.postAnalytics('id', 'token', 'video', 7)
    ).rejects.toThrow('daily YouTube limit');
  });

  it('deletes a video', async () => {
    api.remove.mockResolvedValue({ status: 204 });
    expect(await provider.deletePost('id', 'token', 'video')).toBe(true);
    expect(api.remove).toHaveBeenCalledWith({ id: 'video' });
  });

  it('notifies subscribers unless the post turned it off', async () => {
    vi.spyOn(provider as any, 'youtubeMediaSize').mockResolvedValue(10);
    const fetch = vi
      .spyOn(provider, 'fetch')
      .mockResolvedValue({ headers: new Headers({ location: 'uri' }) } as any);
    const url = async (settings: any) => {
      await provider.postPending(
        'id',
        'token',
        [
          {
            id: 'post',
            message: '',
            settings,
            media: [{ type: 'video', path: 'https://x.test/a.mp4' }],
          },
        ],
        {} as any
      );
      return fetch.mock.lastCall![0];
    };
    expect(await url({ title: 'a' })).toContain('notifySubscribers=true');
    expect(await url({ notify_subscribers: true })).toContain(
      'notifySubscribers=true'
    );
    expect(await url({ notify_subscribers: false })).toContain(
      'notifySubscribers=false'
    );
    expect(await url(provider.testPostSettings)).toContain(
      'notifySubscribers=false'
    );
    fetch.mockRestore();
  });

  it('has valid settings for a test post, private and quiet', async () => {
    expect(
      await validate(
        plainToInstance(YoutubeSettingsDto, provider.testPostSettings)
      )
    ).toEqual([]);
    expect(provider.testPostSettings.type).toBe('private');
  });
});
