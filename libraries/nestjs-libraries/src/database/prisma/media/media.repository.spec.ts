import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MediaRepository } from '@gitroom/nestjs-libraries/database/prisma/media/media.repository';

const media = [
  { id: 'explicit', path: 'https://cdn/explicit.png', customerId: 'client-a' },
  { id: 'by-id', path: 'https://cdn/by-id.png' },
  { id: 'by-path', path: 'https://cdn/by-path.mp4' },
  { id: 'thumbnail', path: 'https://cdn/thumbnail.jpg' },
  { id: 'creative', path: 'https://cdn/creative.png' },
  { id: 'unused', path: 'https://cdn/unused.png' },
  { id: 'of-deleted', path: 'https://cdn/deleted.png', customerId: 'deleted' },
].map((p, index) => ({
  customerId: null as string | null,
  ...p,
  createdAt: new Date(2026, 0, 31 - index),
}));

const posts = [
  {
    id: '1',
    integrationId: 'channel-a',
    image: JSON.stringify([
      { id: 'by-id', path: 'https://old/by-id.png' },
      { id: 'random', path: 'https://cdn/by-path.mp4' },
    ]),
    settings: '{}',
  },
  {
    id: '2',
    integrationId: 'channel-b',
    image: 'not json',
    settings: JSON.stringify({
      subreddit: [
        { value: { thumbnail: { id: 'x', path: 'https://cdn/thumbnail.jpg' } } },
      ],
    }),
  },
];

// only what the repository asks for: AND, OR, in and the client
const matches = (row: any, where: any): boolean =>
  Object.entries(where).every(([key, value]: [string, any]) => {
    if (key === 'AND') return value.every((p: any) => matches(row, p));
    if (key === 'OR') return value.some((p: any) => matches(row, p));
    if (key === 'customer') return row.customerId === 'deleted';
    if (key === 'id' || key === 'path') return value.in.includes(row[key]);
    if (key === 'customerId') return row.customerId === value;
    return true;
  });

describe('Media filters', () => {
  const findMedia = vi.fn();
  const countMedia = vi.fn();
  const findPosts = vi.fn();
  const findCreatives = vi.fn();
  const findIntegrations = vi.fn();
  const updateMany = vi.fn();
  const repository = new MediaRepository(
    {
      model: { media: { findMany: findMedia, count: countMedia, updateMany } },
    } as any,
    { model: { post: { findMany: findPosts } } } as any,
    { model: { creative: { findMany: findCreatives } } } as any,
    { model: { integration: { findMany: findIntegrations } } } as any,
    { model: { customer: { findFirst: vi.fn() } } } as any
  );
  const idsOf = async (filters: any) =>
    (await repository.getMedia('org', 1, undefined, filters)).results.map(
      (p) => p.id
    );

  beforeEach(() => {
    vi.clearAllMocks();
    countMedia.mockResolvedValue(40);
    findMedia.mockImplementation(async ({ where }: any) =>
      media.filter((p) => matches(p, where))
    );
    findPosts.mockImplementation(async ({ where }: any) =>
      posts.filter((p) => where.integrationId.in.includes(p.integrationId))
    );
    findCreatives.mockResolvedValue([]);
    findIntegrations.mockResolvedValue([{ id: 'channel-a' }]);
  });

  it('reads one page and nothing else without a client or channel', async () => {
    const result = await repository.getMedia('org', 2, ' logo ');

    expect(result.pages).toBe(3);
    expect(findPosts).not.toHaveBeenCalled();
    expect(findCreatives).not.toHaveBeenCalled();
    expect(findMedia).toHaveBeenCalledTimes(1);
    expect(findMedia.mock.calls[0][0]).toMatchObject({
      skip: 18,
      take: 18,
      where: {
        organizationId: 'org',
        deletedAt: null,
        status: { not: 'processing' },
        originalName: { contains: 'logo', mode: 'insensitive' },
      },
    });
  });

  it('shows a client its own files and the ones it uses, newest first', async () => {
    findCreatives.mockResolvedValue([
      { mediaIds: ['creative'], versions: [{ media: [] }] },
    ]);

    expect(await idsOf({ customer: 'client-a' })).toEqual([
      'explicit',
      'by-id',
      'by-path',
      'creative',
    ]);
  });

  it('finds the thumbnail in the settings of a post of the channel', async () => {
    expect(await idsOf({ integration: 'channel-b' })).toEqual(['thumbnail']);
  });

  it('combines the client and the channel', async () => {
    expect(
      await idsOf({ customer: 'client-a', integration: 'channel-a' })
    ).toEqual(['by-id', 'by-path']);
    expect(
      await idsOf({ customer: 'client-a', integration: 'channel-b' })
    ).toEqual([]);
  });

  it('keeps used files out of "No client yet", not the ones of deleted clients', async () => {
    expect(await idsOf({ customer: 'none' })).toEqual([
      'thumbnail',
      'creative',
      'unused',
      'of-deleted',
    ]);
  });

  it('looks up many files in batches and pages the result', async () => {
    const many = Array.from({ length: 4500 }, (_, i) => ({
      id: `m${i}`,
      path: `https://cdn/${i}.png`,
      createdAt: new Date(2026, 0, 1, 0, 0, -i),
    }));
    findPosts.mockResolvedValue([
      { id: '1', image: JSON.stringify(many), settings: null },
    ]);
    findMedia.mockImplementation(async ({ where }: any) =>
      many.filter((p) => matches(p, where))
    );

    const result = await repository.getMedia('org', 2, undefined, {
      integration: 'channel-a',
    });
    expect(result).toMatchObject({ total: 4500, pages: 250 });
    expect(result.results.map((p) => p.id)).toEqual(
      many.slice(18, 36).map((p) => p.id)
    );
    for (const [{ where }] of findMedia.mock.calls) {
      const last = where.AND?.[1];
      expect((last?.id || last?.path || where.id).in.length).toBeLessThan(2001);
    }
  });

  it('reads the posts in batches', async () => {
    findPosts
      .mockResolvedValueOnce(
        Array.from({ length: 2000 }, (_, i) => ({ id: `p${i}`, image: '[]' }))
      )
      .mockResolvedValueOnce([posts[0]]);

    expect(await idsOf({ integration: 'channel-a' })).toEqual([
      'by-id',
      'by-path',
    ]);
    expect(findPosts.mock.calls[1][0].where.id).toEqual({ gt: 'p1999' });
  });

  it('only moves files of the organization', async () => {
    await repository.changeCustomer('org', ['by-id'], null);
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['by-id'] }, organizationId: 'org', deletedAt: null },
      data: { customerId: null },
    });
  });
});
