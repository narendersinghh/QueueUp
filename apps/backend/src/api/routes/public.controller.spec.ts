import { describe, expect, it, vi } from 'vitest';

vi.mock('@gitroom/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: { get: vi.fn(), set: vi.fn(), del: vi.fn() },
}));
vi.mock('@gitroom/nestjs-libraries/upload/upload.factory', () => ({
  UploadFactory: { createStorage: () => ({}) },
}));
vi.mock('@gitroom/nestjs-libraries/chat/mastra.store', () => ({
  pStore: undefined,
}));

import { PublicController } from '@gitroom/backend/api/routes/public.controller';

describe('the public preview of a post', () => {
  it('has neither the stored error nor the tokens of the channel', async () => {
    const controller: any = Object.create(PublicController.prototype);
    controller._postsService = {
      getPostsRecursively: async () => [
        {
          id: 'post',
          content: 'Hello',
          error: 'raw failure',
          childrenPost: [{ error: 'raw failure' }],
          integration: { id: 'channel', name: 'Acme', token: 'secret' },
        },
      ],
    };
    const preview = await controller.getPreview('post');
    expect(preview[0]).toMatchObject({
      id: 'post',
      content: 'Hello',
      integration: { id: 'channel', name: 'Acme' },
    });
    expect(JSON.stringify(preview)).not.toMatch(/raw failure|secret/);
  });
});
