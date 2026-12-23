import { beforeEach, describe, expect, it, vi } from 'vitest';

const redisSet = vi.hoisted(() => vi.fn());
vi.mock('@gitroom/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: { set: redisSet },
}));
const removeFile = vi.hoisted(() => vi.fn());
vi.mock('@gitroom/nestjs-libraries/upload/upload.factory', () => ({
  UploadFactory: {
    createStorage: () => ({
      removeFile,
      isStored: (path: string) => path.startsWith('/stored/'),
    }),
    createProcessor: (): null => null,
  },
}));

import {
  DELETED_FILES_DAYS,
  MediaService,
} from '@gitroom/nestjs-libraries/database/prisma/media/media.service';

const file = (id: string, path: string, thumbnail: string | null = null) => ({
  id,
  path,
  thumbnail,
});

describe('Clean-up of deleted media', () => {
  const repository = {
    getOldDeleted: vi.fn(),
    getUsedMarks: vi.fn(),
    deleteOld: vi.fn(),
  };
  const service = new MediaService(
    repository as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any
  );
  const clean = async (files: any[], used: string[] = []) => {
    repository.getOldDeleted.mockResolvedValue(files);
    repository.getUsedMarks.mockResolvedValue(new Set(used));
    await service.deleteOldFiles();
    return {
      files: removeFile.mock.calls.map(([path]) => path),
      rows: repository.deleteOld.mock.calls.map(([id]) => id),
    };
  };

  beforeEach(() => {
    vi.clearAllMocks();
    redisSet.mockResolvedValue('OK');
    removeFile.mockReset().mockResolvedValue(undefined);
  });

  it('removes the file and the row after the days', async () => {
    expect(await clean([file('a', '/stored/aaaaaaaa.png')])).toEqual({
      files: ['/stored/aaaaaaaa.png'],
      rows: ['a'],
    });
    const [before] = repository.getOldDeleted.mock.calls[0];
    expect(
      Math.round((Date.now() - before.getTime()) / 24 / 60 / 60 / 1000)
    ).toBe(DELETED_FILES_DAYS);
  });

  it('runs on one instance, and reads nothing without deleted files', async () => {
    await clean([]);
    expect(repository.getUsedMarks).not.toHaveBeenCalled();
    redisSet.mockResolvedValue(null);
    repository.getOldDeleted.mockClear();
    await clean([file('a', '/stored/aaaaaaaa.png')]);
    expect(repository.getOldDeleted).not.toHaveBeenCalled();
  });

  it('keeps what is used, by its id or its name', async () => {
    expect(
      await clean(
        [
          file('a', '/stored/aaaaaaaa.png'),
          file('b', '/stored/bbbbbbbb.png'),
          file('c', '/stored/cccccccc.png'),
        ],
        ['a', 'bbbbbbbb']
      )
    ).toEqual({ files: ['/stored/cccccccc.png'], rows: ['c'] });
  });

  it('keeps the same file of another row, also as its thumbnail', async () => {
    expect(
      await clean(
        [
          file('thumbnail', '/stored/tttttttt.png'),
          file('copy', '/stored/aaaaaaaa.png'),
          file('used', '/stored/aaaaaaaa.png', '/stored/tttttttt.png'),
        ],
        ['used']
      )
    ).toEqual({ files: [], rows: [] });
  });

  it('removes its own thumbnail, unless something else has it', async () => {
    expect(
      await clean(
        [
          file('a', '/stored/aaaaaaaa.mp4', '/stored/tttttttt.png'),
          file('b', '/stored/bbbbbbbb.mp4', '/stored/uuuuuuuu.png'),
          file('c', '/stored/cccccccc.mp4', 'https://else.com/vvvvvvvv.png'),
        ],
        ['uuuuuuuu']
      )
    ).toEqual({
      files: [
        '/stored/aaaaaaaa.mp4',
        '/stored/tttttttt.png',
        '/stored/bbbbbbbb.mp4',
        '/stored/cccccccc.mp4',
      ],
      rows: ['a', 'b', 'c'],
    });
  });

  it('only removes the row of a file somewhere else', async () => {
    expect(await clean([file('a', 'https://else.com/a b.png')])).toEqual({
      files: [],
      rows: ['a'],
    });
  });

  it('keeps a file of ours it cannot look for', async () => {
    expect(await clean([file('a', '/stored/my logo.png')])).toEqual({
      files: [],
      rows: [],
    });
  });

  it('goes on when one fails, a file that is gone counts as removed', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    removeFile
      .mockRejectedValueOnce(new Error('timeout'))
      .mockRejectedValueOnce(Object.assign(new Error(), { code: 'ENOENT' }));
    expect(
      (
        await clean([
          file('a', '/stored/aaaaaaaa.png'),
          file('b', '/stored/bbbbbbbb.png'),
          file('c', '/stored/cccccccc.png'),
        ])
      ).rows
    ).toEqual(['b', 'c']);
    expect(log).toHaveBeenCalledTimes(1);
    log.mockRestore();
  });
});
