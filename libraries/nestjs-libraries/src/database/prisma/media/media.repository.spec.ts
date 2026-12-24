import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fileMark,
  MediaRepository,
} from '@gitroom/nestjs-libraries/database/prisma/media/media.repository';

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
    { model: { customer: { findFirst: vi.fn() } } } as any,
    {} as any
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

describe('Files that are used', () => {
  const owners = [
    'post',
    'comments',
    'creative',
    'creativeDesign',
    'customer',
    'integration',
    'sets',
    'signatures',
    'autoPost',
    'plugs',
    'automation',
    'clipping',
    'announcement',
    'instanceSetting',
  ];
  const before = new Date();
  const usedIn = async (rows: Record<string, any[]>) => {
    const table = (name: string) => ({
      // a page at a time, like the database
      findMany: vi.fn(async ({ where, take }: any) =>
        (rows[name] || [])
          .filter((p) => !where?.id || p.id > where.id.gt)
          .slice(0, take)
      ),
    });
    const repository = new MediaRepository(
      { model: { media: table('media') } } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {
        model: Object.fromEntries(owners.map((p) => [p, table(p)])),
      } as any
    );
    return [
      ...(await repository.getUsedMarks(
        new Set(['0a1b2c3d4e5f', 'media-id-1234']),
        before
      )),
    ];
  };

  it('knows a file by its name', () => {
    expect(fileMark('https://a.com/uploads/2026/01/01/0a1b2c3d4e5f.png')).toBe(
      '0a1b2c3d4e5f'
    );
    expect(fileMark('https://a.com/AbCdEfGhIj.mp4?x=/1.png')).toBe(
      'AbCdEfGhIj'
    );
    expect(fileMark('https://a.com/my photo.png')).toBeNull();
    expect(fileMark('https://a.com/a.png')).toBeNull();
  });

  it('finds the name or the id anywhere', async () => {
    const path = 'https://old.example/uploads/2026/01/01/0a1b2c3d4e5f.png';
    for (const [name, row, mark] of [
      ['media', { thumbnail: path }, '0a1b2c3d4e5f'],
      ['post', { image: JSON.stringify([{ id: 'own', path }]) }, '0a1b2c3d4e5f'],
      ['post', { settings: JSON.stringify({ a: [{ path }] }) }, '0a1b2c3d4e5f'],
      ['post', { content: `<p>${path}</p>` }, '0a1b2c3d4e5f'],
      ['creative', { mediaIds: ['media-id-1234'] }, 'media-id-1234'],
      ['creative', { versions: [{ media: [{ path }] }] }, '0a1b2c3d4e5f'],
      ['creativeDesign', { images: [{ name: 'photo1', path }] }, '0a1b2c3d4e5f'],
      ['customer', { logoId: 'media-id-1234' }, 'media-id-1234'],
      ['customer', { logoDarkId: 'media-id-1234' }, 'media-id-1234'],
      [
        'integration',
        { picture: `/image?url=${encodeURIComponent(path)}` },
        '0a1b2c3d4e5f',
      ],
      ['sets', { content: JSON.stringify({ path }) }, '0a1b2c3d4e5f'],
      ['clipping', { clips: [{ path }] }, '0a1b2c3d4e5f'],
      ['instanceSetting', { value: path }, '0a1b2c3d4e5f'],
    ] as [string, any, string][]) {
      expect([name, await usedIn({ [name]: [{ id: 'row', ...row }] })]).toEqual(
        [name, [mark]]
      );
    }
    expect(await usedIn({ post: [{ id: 'row', content: 'x' }] })).toEqual([]);
  });

  it('reads further than the first page', async () => {
    const posts = Array.from({ length: 1201 }, (_, index) => ({
      id: String(index).padStart(5, '0'),
      image: index === 1200 ? '"/0a1b2c3d4e5f.png"' : '[]',
    }));
    expect(await usedIn({ post: posts })).toEqual(['0a1b2c3d4e5f']);
  });
});
