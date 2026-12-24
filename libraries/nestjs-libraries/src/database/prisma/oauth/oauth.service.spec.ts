import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '@gitroom/helpers/auth/auth.service';
import { OAuthService } from './oauth.service';

describe('getOrgByOAuthToken', () => {
  const find = (organizations: object[]) => {
    vi.spyOn(AuthService, 'fixedEncryption').mockReturnValue('encrypted');
    const authorization = { organizationId: 'org', user: { organizations } };
    return new (OAuthService as any)({
      findByAccessToken: async () => authorization,
    }).getOrgByOAuthToken('pos_token');
  };
  const member = {
    organizationId: 'org',
    disabled: false,
    role: 'USER',
    teamRoles: [] as string[],
  };

  it('works for a member of the workspace', async () => {
    expect(await find([member])).toBeTruthy();
  });

  it('stops when the person is removed, disabled or gets a creative role', async () => {
    expect(await find([{ ...member, organizationId: 'other' }])).toBeNull();
    expect(await find([{ ...member, disabled: true }])).toBeNull();
    expect(await find([{ ...member, teamRoles: ['DESIGNER'] }])).toBeNull();
  });
});
