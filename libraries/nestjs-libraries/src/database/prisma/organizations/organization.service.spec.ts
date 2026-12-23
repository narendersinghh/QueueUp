import { describe, expect, it, vi } from 'vitest';

vi.mock('@gitroom/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: { get: vi.fn(), set: vi.fn(), del: vi.fn() },
}));

import { AuthService } from '@gitroom/helpers/auth/auth.service';
import { OrganizationService } from '@gitroom/nestjs-libraries/database/prisma/organizations/organization.service';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test';
process.env.FRONTEND_URL = 'https://app.example.com';

const stored = {
  id: 'invite',
  organizationId: 'org',
  organization: { name: 'Agency', deletedAt: null },
  email: 'dina@example.com',
  role: 'USER',
  teamRoles: ['DESIGNER'],
  customerIds: [] as string[],
  token: 'link',
  emailToken: 'mailed',
  expiresAt: new Date(Date.now() + 1000000),
  acceptedAt: null as Date | null,
};

const setup = (invite: any = {}, emailProvider = true) => {
  const row = { ...stored, ...invite };
  const repository = {
    getInviteByToken: vi.fn(async (token: string) =>
      [row.token, row.emailToken].includes(token) ? row : null
    ),
    claimInvite: vi.fn(async (id: string, claim: boolean) => {
      if (claim && row.acceptedAt) {
        return false;
      }
      row.acceptedAt = claim ? new Date() : null;
      return true;
    }),
    createUserInOrg: vi.fn(async (_: any, body: any) => ({ id: 'u', ...body })),
    getOrgsByUserId: vi.fn(async (): Promise<any[]> => []),
    addUserToOrg: vi.fn(async (): Promise<any> => ({ organizationId: 'org' })),
    getOrgById: vi.fn(async () => ({ id: 'org', name: 'Agency' })),
    isInviteUsed: vi.fn(async (): Promise<any> => null),
    isMember: vi.fn(async (): Promise<any> => null),
    deleteInvites: vi.fn(),
    createInvite: vi.fn(async () => row),
    deleteTeamMember: vi.fn(),
    inviteEmailed: vi.fn(),
    getUsersByEmail: vi.fn(async (): Promise<any[]> => []),
  };
  const notifications = {
    sendEmail: vi.fn(),
    hasEmailProvider: () => emailProvider,
  };
  const service = new OrganizationService(
    repository as any,
    notifications as any
  );
  return { service, repository, notifications, row };
};

const open = async (service: OrganizationService, token: string) =>
  (await service.getInviteByToken(token)).invite!;
const dina = { email: 'dina@example.com', provider: 'LOCAL' as const };

describe('team invitations', () => {
  it('makes an account in the team of the inviter, once', async () => {
    const { service, repository } = setup();
    const invite = await open(service, 'mailed');
    expect(await service.createInvitedUser(invite, dina, '', '')).toMatchObject(
      { activated: true }
    );
    expect(repository.createUserInOrg.mock.calls[0][0]).toMatchObject({
      orgId: 'org',
      role: 'USER',
      teamRoles: ['DESIGNER'],
    });
    expect(await service.createInvitedUser(invite, dina, '', '')).toBe(false);
    expect(repository.createUserInOrg).toHaveBeenCalledTimes(1);
    expect(await service.getInviteByToken('mailed')).toEqual({
      problem: 'used',
    });
  });

  it('only skips the activation email for the link of the email', async () => {
    const { service } = setup();
    expect(
      await service.createInvitedUser(await open(service, 'link'), dina, '', '')
    ).toMatchObject({ activated: false });
    const without = setup({}, false).service;
    expect(
      await without.createInvitedUser(await open(without, 'link'), dina, '', '')
    ).toMatchObject({ activated: true });
  });

  it('is only for the invited address', async () => {
    const { service, repository, row } = setup();
    const invite = await open(service, 'link');
    expect(
      await service.joinByInvite(
        { id: 'x', email: 'other@example.com' },
        invite
      )
    ).toBe(false);
    expect(repository.addUserToOrg).not.toHaveBeenCalled();
    expect(row.acceptedAt).toBeNull();
    expect(
      await service.joinByInvite({ id: 'x', email: 'Dina@Example.com' }, invite)
    ).toEqual({ organizationId: 'org' });
  });

  it('can be used again when joining failed', async () => {
    const { service, repository, row } = setup();
    repository.createUserInOrg.mockRejectedValueOnce(new Error('database'));
    const invite = await open(service, 'link');
    await expect(
      service.createInvitedUser(invite, dina, '', '')
    ).rejects.toThrow('database');
    expect(row.acceptedAt).toBeNull();
  });

  it('says when a link expired or is wrong', async () => {
    const { service } = setup({ expiresAt: new Date(Date.now() - 1000) });
    expect(await service.getInviteByToken('link')).toEqual({
      problem: 'expired',
    });
    expect(await service.getInviteByToken('nothing')).toEqual({
      problem: 'not_found',
    });
  });

  it('still opens the links sent before they were stored', async () => {
    const { service, repository } = setup();
    const link = (timeLimit: string) =>
      AuthService.signJWT({
        id: 'old',
        orgId: 'org',
        role: 'USER',
        email: 'Dina@example.com',
        timeLimit,
      });
    expect(await open(service, link('2999-01-01 00:00:00'))).toMatchObject({
      organization: 'Agency',
      email: 'dina@example.com',
      proven: false,
    });
    expect(await service.getInviteByToken(link('2020-01-01 00:00:00'))).toEqual(
      { problem: 'expired' }
    );
    // an account token is signed with the same secret
    expect(
      await service.getInviteByToken(AuthService.signJWT({ id: 'user' }))
    ).toEqual({ problem: 'not_found' });
    repository.isInviteUsed.mockResolvedValue({ id: 'user' });
    expect(await service.getInviteByToken(link('2999-01-01 00:00:00'))).toEqual(
      { problem: 'used' }
    );
  });

  it('is only for admins, and never shows them the link of the email', async () => {
    const { service, notifications, repository } = setup();
    const org = (role: string) =>
      ({ id: 'org', name: 'Agency', users: [{ role }] } as any);
    const user = { id: 'me', email: 'me@example.com' } as any;
    const body = { email: 'dina@example.com', role: 'ADMIN', sendEmail: true };
    await expect(
      service.inviteTeamMember(org('USER'), user, body as any)
    ).rejects.toThrow('Only an admin');
    await expect(
      service.deleteTeamMember(org('USER'), user, 'x')
    ).rejects.toThrow('Only an admin');
    await expect(
      service.deleteTeamMember(org('ADMIN'), user, 'me')
    ).rejects.toThrow('yourself');

    expect(
      await service.inviteTeamMember(org('ADMIN'), user, body as any)
    ).toEqual({ url: 'https://app.example.com/join/link', emailed: true });
    expect(notifications.sendEmail.mock.calls[0][2]).toContain('/join/mailed');
    repository.isMember.mockResolvedValue({ id: 'member' });
    await expect(
      service.inviteTeamMember(org('ADMIN'), user, body as any)
    ).rejects.toThrow('in the team already');
  });

  it('keeps the invitation when the email cannot be sent', async () => {
    const org = {
      id: 'org',
      name: 'Agency',
      users: [{ role: 'ADMIN' }],
    } as any;
    const user = { id: 'me', email: 'me@example.com' } as any;
    const body = { email: 'dina@example.com', role: 'ADMIN', sendEmail: true };
    const failing = setup();
    failing.notifications.sendEmail.mockRejectedValue(new Error('smtp'));
    for (const { service, repository } of [failing, setup({}, false)]) {
      expect(await service.inviteTeamMember(org, user, body as any)).toEqual({
        url: 'https://app.example.com/join/link',
        emailed: false,
      });
      expect(repository.inviteEmailed).not.toHaveBeenCalled();
      expect(repository.deleteInvites).toHaveBeenCalledTimes(1);
    }
  });

  it('is not used up by a member who is switched off', async () => {
    const { service, repository, row } = setup();
    repository.getOrgsByUserId.mockResolvedValue([
      { id: 'org', users: [{ disabled: true }] },
    ]);
    const invite = await open(service, 'link');
    expect(
      await service.joinByInvite({ id: 'x', email: 'dina@example.com' }, invite)
    ).toBe(false);
    expect(row.acceptedAt).toBeNull();
  });

  it('knows who signs in without a password', async () => {
    const { service, repository } = setup();
    expect(await service.getSocialLogin('dina@example.com')).toBeNull();
    repository.getUsersByEmail.mockResolvedValue([
      { providerName: 'LOCAL', deletedAt: null },
      { providerName: 'GITHUB', deletedAt: new Date() },
      { providerName: 'GOOGLE', deletedAt: null },
    ]);
    expect(await service.getSocialLogin('dina@example.com')).toBe('Google');
  });
});
