import { describe, expect, it, vi } from 'vitest';

vi.mock('@gitroom/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: { get: vi.fn(), set: vi.fn(), del: vi.fn() },
}));
vi.mock('@gitroom/nestjs-libraries/upload/upload.factory', () => ({
  UploadFactory: { createStorage: () => ({}) },
}));

import { ErrorLogService } from '@gitroom/nestjs-libraries/database/prisma/logs/error.log.service';
import { PostsService } from '@gitroom/nestjs-libraries/database/prisma/posts/posts.service';

const changeState = async (integration: any) => {
  const record = vi.fn(async () => undefined);
  const service: any = Object.create(PostsService.prototype);
  service._postRepository = {
    changeState: async () => ({
      id: 'post',
      group: 'group',
      organizationId: 'org',
      integrationId: 'channel',
      integration,
    }),
  };
  service._errorLogService = { record };
  await service.changeState('post', 'ERROR', 'Channel disabled');
  return (record.mock.calls as any)[0][0].extra;
};

const ids = { postId: 'post', group: 'group', integrationId: 'channel' };

describe('a failed post in the error log', () => {
  it('names the client and the channel', async () => {
    expect(
      await changeState({
        providerIdentifier: 'facebook',
        name: 'Acme page',
        customer: { name: 'Acme' },
      })
    ).toEqual({ ...ids, channelName: 'Acme page', clientName: 'Acme' });
  });

  it('is recorded without a client, a name or a channel', async () => {
    expect(
      await changeState({
        providerIdentifier: 'x',
        name: 'Acme',
        customer: null,
      })
    ).toEqual({ ...ids, channelName: 'Acme' });
    expect(await changeState({ providerIdentifier: 'x' })).toEqual(ids);
    expect(await changeState(null)).toEqual(ids);
  });

  it('is found by its client and its channel', async () => {
    const getErrors = vi.fn(async () => [] as any[]);
    const service = new ErrorLogService({
      getErrors,
      countErrors: async () => 0,
      countErrorsBySource: async () => [],
    } as any);
    await service.getErrors(
      { orgId: 'org', userId: 'me', isInstanceAdmin: false },
      { q: 'acme' } as any
    );
    const where = JSON.stringify((getErrors.mock.calls as any)[0][0]);
    expect(where).toContain('"path":["clientName"],"string_contains":"acme"');
    expect(where).toContain('"path":["channelName"],"string_contains":"acme"');
  });
});
