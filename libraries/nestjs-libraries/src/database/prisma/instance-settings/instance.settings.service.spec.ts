import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const setup = async (serverKey: string) => {
  vi.resetModules();
  process.env.OPENAI_API_KEY = serverKey;
  const { InstanceSettingsService } = await import(
    '@gitroom/nestjs-libraries/database/prisma/instance-settings/instance.settings.service'
  );
  const store: Record<string, string> = {};
  const connection = await import(
    '@gitroom/nestjs-libraries/openai/ai.connection'
  );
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
  return { service, store, connection };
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

  const claude = {
    provider: 'anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    model: 'claude-sonnet-5-6',
    key: 'my-own-key-1234',
  };

  it('is stored encrypted, used by the clients and never sent back', async () => {
    const { service, store, connection } = await setup('');
    expect(await service.getAiSettings()).toMatchObject({
      configured: false,
      source: null,
      text: null,
      image: null,
    });

    const saved = await service.saveAiConnection('text', claude);
    expect(saved).toMatchObject({
      configured: true,
      source: 'settings',
      text: { provider: 'anthropic', model: claude.model, ending: '1234' },
      // it makes no pictures
      image: null,
    });
    expect(JSON.stringify(saved)).not.toContain('my-own-key');
    expect(store.ai).not.toContain('my-own-key');
    expect(connection.getAiConnection()).toEqual(claude);
  });

  it('still reads a key saved when OpenAI was the only service', async () => {
    const { service, store, connection } = await setup('');
    await service.saveAiConnection('text', { ...claude, key: 'sk-old-5678' });
    store.ai = JSON.stringify({ openaiKey: JSON.parse(store.ai).text.key });
    expect(await service.getAiSettings()).toMatchObject({
      source: 'settings',
      text: { provider: 'openai', ending: '5678' },
      image: { provider: 'openai', ending: '5678' },
    });
    expect(connection.getAiConnection()?.key).toBe('sk-old-5678');
  });

  it('goes back to the key of the server when it is removed', async () => {
    const { service, connection } = await setup('sk-server-9999');
    // the pictures: the chosen service makes none, the server key does
    expect(await service.saveAiConnection('text', claude)).toMatchObject({
      text: { provider: 'anthropic' },
      image: { provider: 'openai', ending: '9999' },
    });
    expect(await service.saveAiConnection('text', null)).toMatchObject({
      configured: true,
      source: 'server',
      text: { provider: 'openai', ending: '9999' },
    });
    expect(connection.getAiConnection()?.key).toBe('sk-server-9999');
  });

  it('keeps the key only for the service it belongs to', async () => {
    const { service } = await setup('');
    await service.saveAiConnection('text', {
      ...claude,
      provider: 'custom',
      baseUrl: 'https://one.example.com/v1',
    });
    const from = (baseUrl: string, provider = 'custom') =>
      service.getAiConnectionFrom('text', { provider, baseUrl, model: 'm' });
    expect((await from('https://one.example.com/v1/')).key).toBe(claude.key);
    expect((await from('https://two.example.com/v1')).key).toBe('');
    expect((await from('', 'openrouter')).key).toBe('');
  });

  it('keeps the own key of the images when both use the same service', async () => {
    const { service } = await setup('');
    const router = { ...claude, provider: 'openrouter' };
    await service.saveAiConnection('text', { ...router, key: 'sk-text' });
    await service.saveAiConnection('image', { ...router, key: 'sk-image' });
    const { key } = await service.getAiConnectionFrom('image', {
      provider: 'openrouter',
      model: 'other',
    });
    expect(key).toBe('sk-image');
  });
});
