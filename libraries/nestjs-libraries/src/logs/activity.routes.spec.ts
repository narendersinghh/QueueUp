import { describe, expect, it, vi } from 'vitest';

vi.mock('@gitroom/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: { set: async () => 'OK' },
}));

import { ActivityLogService } from '@gitroom/nestjs-libraries/database/prisma/logs/activity.log.service';
import {
  readableActivity,
  resolveActivityRoute,
} from '@gitroom/nestjs-libraries/logs/activity.routes';

describe('Activity log names', () => {
  const written = async (path: string, result: any) => {
    const createActivity = vi.fn();
    const service = new ActivityLogService({
      createActivity,
      getIntegrationsNames: async () => [
        { id: 'x', name: 'digitalnil', providerIdentifier: 'x' },
      ],
    } as any);
    await service.record({
      ...resolveActivityRoute('POST', path, {
        params: { id: 'x' },
        body: {},
        result,
      })!,
      organizationId: 'org',
    });
    return createActivity.mock.calls[0][0].summary;
  };

  it('names the channel and the result of a test post and a check', async () => {
    const test = '/integrations/:id/test-post';
    const check = '/integrations/:id/check-connection';
    expect(await written(test, { published: true })).toBe(
      'Sent a test post to digitalnil (X)'
    );
    expect(await written(test, { published: false, error: 'No credits' })).toBe(
      'Could not send a test post to digitalnil (X) (No credits)'
    );
    expect(await written(check, { ok: true })).toBe(
      'Checked the connection of digitalnil (X): the login works'
    );
    expect(await written('/integrations/:id/time', {})).toBe(
      'Updated posting times for X (digitalnil)'
    );
  });

  it('never shows a route, also in lines written before', () => {
    const row = (method: string, path: string, summary?: string) => ({
      method,
      path,
      action: 'Updated channel',
      summary: summary || `${method} ${path}`,
    });
    expect(readableActivity(row('POST', '/updater/update')).summary).toBe(
      'Started an update of QueueUp'
    );
    expect(
      readableActivity(row('POST', '/integrations/:id/test-post')).summary
    ).toBe('Sent a test post');
    expect(readableActivity(row('POST', '/some-page/:id')).summary).toBe(
      'Created some page'
    );
    const named = row('PUT', '/legal', 'Updated the legal pages');
    expect(readableActivity(named)).toBe(named);
  });
});
