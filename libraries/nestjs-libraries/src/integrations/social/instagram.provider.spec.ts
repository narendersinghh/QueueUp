import { describe, expect, it } from 'vitest';
import { InstagramProvider } from '@gitroom/nestjs-libraries/integrations/social/instagram.provider';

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
