import { describe, expect, it, vi } from 'vitest';

vi.mock('@gitroom/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: { set: async () => 'OK', get: async () => null, del: async () => 1 },
}));
vi.mock('@gitroom/nestjs-libraries/upload/upload.factory', () => ({
  UploadFactory: { createStorage: () => ({}) },
}));

import { PostsRepository } from '@gitroom/nestjs-libraries/database/prisma/posts/posts.repository';
import { PostsService } from '@gitroom/nestjs-libraries/database/prisma/posts/posts.service';

const failure = (type: string, message: string) =>
  JSON.stringify({ cause: { type, failure: { message } } });

const row = (overrides: Record<string, any> = {}) => ({
  id: 'post',
  content: 'Hello',
  publishDate: new Date('2026-12-20T10:00:00Z'),
  state: 'ERROR',
  error: failure('bad_body', 'The caption is too long') as string | null,
  intervalInDays: null as number | null,
  parentPostId: null as string | null,
  batchId: null as string | null,
  group: 'group',
  image: '[]',
  settings: '{}',
  integrationId: 'channel',
  tags: [] as any[],
  integration: {
    id: 'channel',
    name: 'Acme',
    picture: null as string | null,
    providerIdentifier: 'instagram',
    profile: 'acme',
  },
  ...overrides,
});

const load = (rows: any[], batch: any[] = []) => {
  const findMany = vi.fn(async ({ where }: any) =>
    where.batchId ? batch : where.intervalInDays?.not === null ? [] : rows
  );
  const repository = new PostsRepository(
    { model: { post: { findMany, count: async () => rows.length } } } as any,
    ...([{}, {}, {}, {}, {}] as [any, any, any, any, any]),
    { decrypt: (value: string) => value } as any
  );
  vi.spyOn(repository as any, 'decryptIntegration').mockImplementation(
    async (post: any) => post
  );
  const service = new PostsService(
    repository,
    ...([{}, {}, {}, {}, {}, {}, {}, {}, {}] as [
      any,
      any,
      any,
      any,
      any,
      any,
      any,
      any,
      any
    ])
  );
  return { service, findMany };
};

const errorsOf = async (rows: any[]) => {
  const list: any = await load(rows).service.getPostsList('org', {
    page: 0,
    limit: 20,
  } as any);
  return list.p.map((p: any) => p.error);
};

describe('the reason of a failed post', () => {
  it('is in the posts list', async () => {
    expect(await errorsOf([row()])).toEqual(['The caption is too long']);
  });

  it('is never the stored text of an unknown failure', async () => {
    expect(
      await errorsOf([
        row({ error: 'Refresh channel needed' }),
        row({ error: failure('refresh_token', 'secret detail') }),
        row({ error: failure('bad_body', 'Unknown Error') }),
        row({ error: 'some internal text' }),
      ])
    ).toEqual([
      expect.stringContaining('Reconnect the channel'),
      expect.stringContaining('Reconnect the channel'),
      expect.stringContaining('Instagram refused the post'),
      expect.stringContaining('no reason was given'),
    ]);
  });

  it('is there for every failed post, also without a stored one', async () => {
    const reasons = await errorsOf([
      row({ error: null }),
      row({ error: '{}' }),
      row({ error: 'Channel disabled' }),
      row({ error: JSON.stringify({ cause: { timeoutType: 'HEARTBEAT' } }) }),
    ]);
    expect(reasons).toEqual([
      expect.stringContaining('no reason was given'),
      expect.stringContaining('no reason was given'),
      expect.stringContaining('This channel is turned off'),
      expect.stringContaining("couldn't confirm it was published"),
    ]);
  });

  it('is always saved when a post fails', async () => {
    const update = vi.fn(async ({ data }: any) => ({ ...row(), ...data }));
    const repository = new PostsRepository(
      { model: { post: { update } } } as any,
      ...([{}, {}, {}, {}, {}, {}] as [any, any, any, any, any, any])
    );
    const saved = async (state: any, err?: any) => {
      await repository.changeState('post', state, err);
      return update.mock.calls.at(-1)![0].data;
    };
    for (const err of [undefined, '', {}, new Error('gone when stored')]) {
      expect((await saved('ERROR', err)).error).toBe('No reason given');
    }
    expect((await saved('ERROR', 'No Post')).error).toBe('No Post');
    expect(await saved('PUBLISHED')).toEqual({ state: 'PUBLISHED' });
  });

  it('is left out once a retry succeeded', async () => {
    expect(
      await errorsOf([row({ state: 'PUBLISHED' }), row({ state: 'QUEUE' })])
    ).toEqual([null, null]);
  });

  it('is in the editor for every channel, without the stored text', async () => {
    const { service } = load(
      [row({ batchId: 'batch', error: 'Refresh channel needed' })],
      [
        row({
          id: 'other',
          group: 'other-group',
          batchId: 'batch',
          integrationId: 'other-channel',
          error: 'Could not confirm the post status',
          integration: {
            ...row().integration,
            id: 'other-channel',
            name: 'Acme page',
            providerIdentifier: 'facebook',
          },
        }),
        row({
          id: 'out',
          group: 'out-group',
          batchId: 'batch',
          integrationId: 'out-channel',
          state: 'PUBLISHED',
        }),
      ]
    );
    const post = await service.getPostsByGroup('org', 'group');
    expect(post.posts[0].error).toContain('Reconnect the channel');
    expect(post.siblings[0].posts[0].error).toContain('your Acme page account');
    expect(post.siblings[1].posts[0].error).toBeNull();
  });

  it('is in a single loaded post, without the stored text', async () => {
    const { service } = load([]);
    vi.spyOn(service, 'getPostsRecursively').mockResolvedValue([
      row({ error: 'some internal text', childrenPost: [row()] }),
    ] as any);
    const post = await service.getPost('org', 'post');
    expect(post.posts[0].error).toContain('no reason was given');
    expect(post.posts[0]).not.toHaveProperty('childrenPost');
  });
});

describe('a test post on a platform that only takes videos', () => {
  it('sends the sample video and deletes it again', async () => {
    process.env.FRONTEND_URL = 'https://app.test';
    const provider = {
      name: 'Video platform',
      testPostVideo: true,
      testPostSettings: { type: 'private' },
      checkValidity: vi.fn(async () => true),
      post: vi.fn(async (..._: any[]) => [
        { id: 'a', postId: 'video', releaseURL: 'https://v.test/video' },
      ]),
      deletePost: vi.fn(async () => true),
    };
    const service = new PostsService(
      {} as any,
      { getSocialIntegration: () => provider } as any,
      {
        getIntegrationById: async () => ({
          id: 'channel',
          type: 'social',
          providerIdentifier: 'video',
          internalId: 'internal',
          token: 'token',
        }),
        needsPageSelection: () => false,
      } as any,
      ...([{}, {}, {}, {}, {}, {}, {}] as [any, any, any, any, any, any, any])
    );
    expect(
      await service.sendTestPost(
        { id: 'org', subscription: {} } as any,
        'channel',
        {}
      )
    ).toMatchObject({ published: true, deleted: true });
    const [details] = provider.post.mock.calls[0][2];
    expect(details.media).toEqual([
      { type: 'video', path: 'https://app.test/test-post.mp4' },
    ]);
    expect(details.settings).toEqual({ type: 'private' });
    expect(provider.deletePost).toHaveBeenCalled();
  });
});
