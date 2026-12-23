import { afterEach, describe, expect, it, vi } from 'vitest';
import { XProvider } from '@gitroom/nestjs-libraries/integrations/social/x.provider';
import { IntegrationManager } from '@gitroom/nestjs-libraries/integrations/integration.manager';

describe('X connection check and credits', () => {
  const answer = (status: number, body: any) => {
    const mock = vi.fn(
      async (..._: any[]) => new Response(JSON.stringify(body), { status })
    );
    vi.stubGlobal('fetch', mock);
    return mock;
  };
  const login = { token: 'login:o2' } as any;

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('checks the login when asked and never in the daily check', async () => {
    const mock = answer(200, { data: { id: '1' } });
    await new XProvider().checkConnection(login);
    expect(mock.mock.calls[0][0]).toBe('https://api.x.com/2/users/me');
    expect(mock.mock.calls[0][1].headers.Authorization).toBe('Bearer login');

    const daily = new IntegrationManager().getConnectionCheckIdentifiers();
    expect(daily).toContain('facebook');
    expect(daily).not.toContain('x');

    answer(401, { title: 'Unauthorized' });
    await expect(new XProvider().checkConnection(login)).rejects.toThrow();
  });

  it('reads the balance with a login only without app keys, and says so', async () => {
    for (const key of ['X_BEARER_TOKEN', 'X_API_KEY', 'X_API_SECRET']) {
      vi.stubEnv(key, '');
    }
    const provider = new XProvider();
    const mock = answer(200, { data: { total_balance: 3.5 } });
    expect(provider.usageNeedsLogin()).toBe(true);
    expect((await provider.appUsage())[0].value).toBe('Not checked');
    const [read] = await provider.appUsage(login);
    expect(read).toMatchObject({ value: '$3.50', balance: 3.5 });
    expect(read.caveat).toContain('X_BEARER_TOKEN');

    vi.stubEnv('X_BEARER_TOKEN', 'app');
    expect(provider.usageNeedsLogin()).toBe(false);
    expect((await provider.appUsage())[0].caveat).toBeUndefined();
    expect(mock.mock.calls.at(-1)![1].headers.Authorization).toBe('Bearer app');
  });
});
