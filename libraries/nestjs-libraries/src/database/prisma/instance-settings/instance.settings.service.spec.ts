import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const setup = async (serverKey: string) => {
  vi.resetModules();
  process.env.OPENAI_API_KEY = serverKey;
  const { InstanceSettingsService } = await import(
    '@gitroom/nestjs-libraries/database/prisma/instance-settings/instance.settings.service'
  );
  const store: Record<string, string> = {};
  const repository = {
    getSetting: vi.fn(async (key: string) => store[key]),
    setSetting: vi.fn(async (key: string, value: string) => {
      store[key] = value;
    }),
  };
  const service = new InstanceSettingsService(
    repository as any,
    { canEncrypt: () => false } as any
  );
  return { service, store };
};

describe('the AI key of the instance', () => {
  const { OPENAI_API_KEY, JWT_SECRET } = process.env;
  beforeEach(() => {
    process.env.JWT_SECRET = 'a-test-secret';
  });
  afterEach(() => {
    process.env.OPENAI_API_KEY = OPENAI_API_KEY || '';
    process.env.JWT_SECRET = JWT_SECRET || '';
  });

  it('is stored encrypted, used by the clients and never sent back', async () => {
    const { service, store } = await setup('');
    expect(await service.getAiSettings()).toEqual({
      configured: false,
      source: null,
      ending: '',
    });

    const saved = await service.saveAiKey('sk-my-own-key-1234');
    expect(saved).toEqual({
      configured: true,
      source: 'settings',
      ending: '1234',
    });
    expect(process.env.OPENAI_API_KEY).toBe('sk-my-own-key-1234');
    expect(store.ai).not.toContain('sk-my-own-key');
  });

  it('goes back to the key of the server when it is removed', async () => {
    const { service } = await setup('sk-server-9999');
    await service.saveAiKey('sk-my-own-key-1234');
    expect(await service.saveAiKey(null)).toEqual({
      configured: true,
      source: 'server',
      ending: '9999',
    });
    expect(process.env.OPENAI_API_KEY).toBe('sk-server-9999');
  });
});
