import { describe, expect, it, vi } from 'vitest';
import { InstagramProvider } from '@gitroom/nestjs-libraries/integrations/social/instagram.provider';
import { InstagramStandaloneProvider } from '@gitroom/nestjs-libraries/integrations/social/instagram.standalone.provider';
import { metaLoginError } from '@gitroom/nestjs-libraries/integrations/social/facebook.provider';

// Collaborators and people tags: the handles as typed in the editor
describe('Instagram handles', () => {
  const instagram = new InstagramProvider() as any;

  it('sends usernames the way Instagram stores them', () => {
    expect(instagram.stripHandle('RAKESH.SHUKLA.VOSD')).toBe('rakesh.shukla.vosd');
    expect(instagram.stripHandle(' @@Some_Account ')).toBe('some_account');
  });

  it("names the collaborator Meta couldn't load", () => {
    const body = JSON.stringify({
      error: {
        message: 'Invalid user id',
        code: 110,
        error_subcode: 2207018,
        error_user_msg: 'The following user(s) cannot be accessed: someone',
      },
    });
    const error = instagram.handleErrors(body, 400);
    expect(error.type).toBe('bad-body');
    expect(error.value).toContain(
      '(The following user(s) cannot be accessed: someone)'
    );
  });
});

// A refused login: Meta's own reason reaches the user and the error log
describe('Meta login errors', () => {
  const instagram = new InstagramProvider() as any;

  it('names a changed password', () => {
    const body = JSON.stringify({
      error: {
        message: 'Error validating access token: The user has changed the password.',
        code: 190,
        error_subcode: 460,
      },
    });
    const error = instagram.handleErrors(body, 400);
    expect(error.type).toBe('refresh-token');
    expect(error.value).toContain('The password of the account was changed');
    expect(error.value).toContain('Meta error 190/460');
  });

  it('disconnects on a security checkpoint, a refresh cannot help', () => {
    const error = metaLoginError(
      JSON.stringify({ error: { message: 'Checkpoint', code: 190, error_subcode: 459 } })
    );
    expect(error?.type).toBe('disconnect');
  });

  it('keeps a refused login without a known subcode', () => {
    const error = metaLoginError(
      JSON.stringify({ error: { message: 'Invalid OAuth access token.', code: 190 } })
    );
    expect(error?.type).toBe('refresh-token');
    expect(error?.value).toContain('Meta rejected the login (Meta error 190');
  });

  it('leaves other errors to the provider', () => {
    expect(metaLoginError(JSON.stringify({ error: { code: 100 } }))).toBeUndefined();
    expect(metaLoginError('not json')).toBeUndefined();
  });
});

// The channel stores "pageToken___userToken": sent whole, Meta answers
// "Malformed access token" (190) and a working channel is marked to reconnect
describe('Instagram connection check', () => {
  const tokenSent = async (provider: any, token: string) => {
    const fetch = vi.spyOn(provider, 'fetch').mockResolvedValue({} as any);
    await provider.checkConnection({ internalId: '17841', token });
    return new URL(fetch.mock.calls[0][0] as string).searchParams.get(
      'access_token'
    );
  };

  it('sends only the page token', async () => {
    const instagram = new InstagramProvider();
    expect(await tokenSent(instagram, 'EAApage___EAAuser')).toBe('EAApage');
    expect(await tokenSent(new InstagramProvider(), 'EAApage')).toBe('EAApage');
  });

  it('sends only the first token of an Instagram login', async () => {
    const standalone = () => new InstagramStandaloneProvider();
    expect(await tokenSent(standalone(), 'EAApage___EAAuser')).toBe('EAApage');
    expect(await tokenSent(standalone(), 'IGAAtoken')).toBe('IGAAtoken');
  });
});
