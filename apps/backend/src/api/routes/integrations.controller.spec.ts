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

import { IntegrationsController } from '@gitroom/backend/api/routes/integrations.controller';

const connect = (refresh: string | undefined, configured: boolean) => {
  const controller: any = Object.create(IntegrationsController.prototype);
  controller._integrationManager = {
    getAllowedSocialsIntegrations: () => ['x'],
    getMigrationTarget: (): undefined => undefined,
    getSocialIntegration: () => ({
      identifier: 'x',
      generateAuthUrl: async () => {
        throw new Error('no keys');
      },
    }),
    checkConfigured: vi.fn(),
    isConfigured: () => configured,
    notConfiguredMessage: () => 'X is not set up on this server yet',
  };
  return controller.getIntegrationUrl(
    'x',
    refresh,
    undefined,
    undefined,
    undefined,
    undefined,
    { id: 'org' }
  );
};

describe('a login page that cannot be opened', () => {
  it('tells a reconnect that the platform has no keys', async () => {
    expect(await connect('channel', false)).toEqual({
      err: true,
      message: 'X is not set up on this server yet',
    });
  });

  it('gives no reason it does not know', async () => {
    expect(await connect('channel', true)).toEqual({ err: true });
    expect(await connect(undefined, false)).toEqual({ err: true });
  });
});
