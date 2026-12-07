import { beforeEach, describe, expect, it } from 'vitest';
import { XProvider } from '@gitroom/nestjs-libraries/integrations/social/x.provider';

// The token formats stored for X channels over time
describe('X stored tokens', () => {
  const x = new XProvider() as any;
  beforeEach(() => {
    process.env.X_API_KEY = 'app-key';
    process.env.X_API_SECRET = 'app-secret';
  });

  it('reads an old OAuth 2.0 token stored with the :o2 suffix', () => {
    expect(x.isOAuth2Token('abc123:o2')).toBe(true);
    expect(x.authHeader('POST', 'https://api.x.com/2/tweets', 'abc123:o2')).toBe(
      'Bearer abc123'
    );
  });

  it('reads an OAuth 2.0 token stored without a suffix', () => {
    expect(x.isOAuth2Token('abc123')).toBe(true);
    expect(x.authHeader('POST', 'https://api.x.com/2/tweets', 'abc123')).toBe(
      'Bearer abc123'
    );
  });

  it('keeps OAuth 1.0a for accessToken:accessSecret', () => {
    expect(x.isOAuth2Token('123-token:secret')).toBe(false);
    expect(
      x.authHeader('POST', 'https://api.x.com/2/tweets', '123-token:secret')
    ).toMatch(/^OAuth .*oauth_token="123-token"/);
  });

  it('only strips a trailing :o2', () => {
    expect(x.withoutOAuth2Suffix('abc:o2')).toBe('abc');
    expect(x.withoutOAuth2Suffix('o2:abc')).toBe('o2:abc');
    expect(x.withoutOAuth2Suffix('abc')).toBe('abc');
  });
});
