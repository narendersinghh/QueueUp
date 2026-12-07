import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  IntegrationManager,
  socialIntegrationList,
} from '@gitroom/nestjs-libraries/integrations/integration.manager';

const FRONTEND_URL = 'https://app.example.com';
const envNames = (p: { requiredEnv?: Array<string | string[]> }) =>
  (p.requiredEnv || []).flatMap((e) => (Array.isArray(e) ? e : [e]));
const allEnvNames = [...new Set(socialIntegrationList.flatMap(envNames))];
const setAllKeys = () =>
  allEnvNames.forEach((name) => (process.env[name] = `value-of-${name}`));
const statusOf = (identifier: string) =>
  new IntegrationManager()
    .getSetupCheck()
    .find((p) => p.identifier === identifier)!;

const original = { ...process.env };
beforeEach(() => {
  allEnvNames.forEach((name) => delete process.env[name]);
  delete process.env.X_URL;
  process.env.FRONTEND_URL = FRONTEND_URL;
});
afterEach(() => {
  process.env = { ...original };
  vi.unstubAllGlobals();
});

describe('Setup check: missing keys', () => {
  it('lists a platform as missing while one of its keys is not set', () => {
    process.env.YOUTUBE_CLIENT_ID = 'id';
    const youtube = statusOf('youtube');
    expect(youtube.status).toBe('missing');
    expect(youtube.env).toEqual([
      { names: ['YOUTUBE_CLIENT_ID'], set: true },
      { names: ['YOUTUBE_CLIENT_SECRET'], set: false },
    ]);
  });

  it('is ready once every key is set', () => {
    process.env.YOUTUBE_CLIENT_ID = 'id';
    process.env.YOUTUBE_CLIENT_SECRET = 'secret';
    expect(statusOf('youtube').status).toBe('ready');
  });

  it('treats a key that is only whitespace as not set', () => {
    process.env.YOUTUBE_CLIENT_ID = 'id';
    process.env.YOUTUBE_CLIENT_SECRET = '  ';
    expect(statusOf('youtube').status).toBe('missing');
  });

  it('accepts any one name of an alternative (X_CLIENT_ID or X_API_KEY)', () => {
    expect(statusOf('x').status).toBe('missing');
    process.env.X_API_KEY = 'key';
    expect(statusOf('x').status).toBe('ready');
  });

  it('shows Google My Business as needing extra setup, not ready, with the YouTube keys', () => {
    process.env.YOUTUBE_CLIENT_ID = 'id';
    process.env.YOUTUBE_CLIENT_SECRET = 'secret';
    const gmb = statusOf('gmb');
    expect(gmb.status).toBe('extra');
    expect(gmb.extraSetup.length).toBeGreaterThan(0);
    expect(gmb.callbackUrl).toBe(`${FRONTEND_URL}/integrations/social/gmb`);
  });

  it('needs the Unified Login configuration for Instagram without a Page', () => {
    process.env.FACEBOOK_APP_ID = 'app';
    process.env.FACEBOOK_APP_SECRET = 'secret';
    const instagram = statusOf('instagram-standalone');
    expect(instagram.status).toBe('missing');
    expect(instagram.env.find((e) => !e.set)?.names).toEqual([
      'INSTAGRAM_CONFIG_ID',
    ]);
  });

  it('never returns the values of the keys', () => {
    setAllKeys();
    const json = JSON.stringify(new IntegrationManager().getSetupCheck());
    expect(json).not.toContain('value-of-');
  });

  it('labels the two TikTok platforms apart', () => {
    const names = new IntegrationManager().getSetupCheck().map((p) => p.name);
    expect(names).toContain('TikTok (personal)');
    expect(names).toContain('TikTok Business');
    expect(new Set(names).size).toBe(names.length);
  });

  it('refuses to connect a platform whose keys are missing', () => {
    expect(() => new IntegrationManager().checkConfigured('youtube')).toThrow(
      /not set up on this server/
    );
    setAllKeys();
    expect(() =>
      new IntegrationManager().checkConfigured('youtube')
    ).not.toThrow();
  });
});

describe('Login links and callback addresses', () => {
  // the platforms that log in with a redirect: their login link must send
  // the person back to the callback address Setup check tells admins to
  // register, or the platform refuses the login
  const redirectProviders = () =>
    new IntegrationManager()
      .getSetupCheck()
      .filter((p) => p.callbackUrl)
      .map((p) => socialIntegrationList.find((s) => s.identifier === p.identifier)!);

  it('uses <FRONTEND_URL>/integrations/social/<platform> as the default callback', () => {
    const check = new IntegrationManager().getSetupCheck();
    for (const p of socialIntegrationList.filter((s) => !s.callbackUrl)) {
      const entry = check.find((c) => c.identifier === p.identifier)!;
      if (entry.callbackUrl) {
        expect(entry.callbackUrl).toBe(
          `${FRONTEND_URL}/integrations/social/${p.identifier}`
        );
      }
    }
  });

  it.each(
    socialIntegrationList
      .filter((p) => envNames(p).length)
      .map((p) => [p.identifier])
  )('%s: the login link carries the registered callback', async (identifier) => {
    // no network: a provider that needs a request to build its link fails
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('no network in tests');
      })
    );
    setAllKeys();
    const provider = socialIntegrationList.find((p) => p.identifier === identifier)!;
    const entry = new IntegrationManager()
      .getSetupCheck()
      .find((p) => p.identifier === identifier)!;
    if (!entry.callbackUrl) {
      return;
    }

    const { url, state } = await provider.generateAuthUrl();
    const link = new URL(url);
    expect(link.protocol).toBe('https:');
    expect(state).toBeTruthy();
    const redirect =
      link.searchParams.get('redirect_uri') ||
      link.searchParams.get('redirect_url') ||
      link.searchParams.get('oauth_callback');
    expect(redirect).toBe(entry.callbackUrl);
    // the app's own id, never its secret, goes into the link
    expect(url).not.toMatch(/value-of-[A-Z_]*SECRET/);
  });

  it('covers every redirect platform', () => {
    setAllKeys();
    expect(redirectProviders().length).toBeGreaterThan(20);
  });

  it('sends X back to X_URL when it is set', async () => {
    setAllKeys();
    process.env.X_URL = 'https://x-callback.example.com';
    expect(statusOf('x').callbackUrl).toBe(
      'https://x-callback.example.com/integrations/social/x'
    );
  });

  it('logs Instagram without a Page in with the Unified Login configuration', async () => {
    setAllKeys();
    const provider = socialIntegrationList.find(
      (p) => p.identifier === 'instagram-standalone'
    )!;
    const link = new URL((await provider.generateAuthUrl()).url);
    expect(link.hostname).toBe('www.facebook.com');
    expect(link.pathname).toMatch(/\/dialog\/oauth$/);
    expect(link.searchParams.get('client_id')).toBe('value-of-FACEBOOK_APP_ID');
    expect(link.searchParams.get('config_id')).toBe(
      'value-of-INSTAGRAM_CONFIG_ID'
    );
    // the configuration holds the permissions
    expect(link.searchParams.has('scope')).toBe(false);
  });
});

describe('Setup check: quotas', () => {
  it('counts YouTube uploads against the daily quota', async () => {
    process.env.YOUTUBE_CLIENT_ID = 'id';
    process.env.YOUTUBE_CLIENT_SECRET = 'secret';
    const manager = new IntegrationManager();
    expect(manager.getDailyQuotaProviders()).toEqual(['youtube']);
    const [youtube] = await manager.getAppUsage({ youtube: 5 });
    expect(youtube.identifier).toBe('youtube');
    expect(youtube.usage[0]).toMatchObject({
      value: '5 of about 6',
      level: 'warning',
    });
    const [full] = await manager.getAppUsage({ youtube: 6 });
    expect(full.usage[0].level).toBe('danger');
  });

  it('only asks the platforms whose keys are set', async () => {
    expect(await new IntegrationManager().getAppUsage({})).toEqual([]);
  });

  it('reports a platform that does not answer instead of failing', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('no network in tests');
      })
    );
    process.env.FACEBOOK_APP_ID = 'app';
    process.env.FACEBOOK_APP_SECRET = 'secret';
    process.env.X_API_KEY = 'key';
    process.env.X_API_SECRET = 'secret';
    const usage = await new IntegrationManager().getAppUsage({});
    expect(usage.map((p) => p.identifier).sort()).toEqual(['facebook', 'x']);
    usage.forEach((p) => expect(p.usage[0].value).toBe('Unavailable'));
  });
});
