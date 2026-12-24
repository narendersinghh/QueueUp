import { CreateOrgUserDto } from '@gitroom/nestjs-libraries/dtos/auth/create.org.user.dto';
import { HttpException, Injectable } from '@nestjs/common';
import { OrganizationRepository } from '@gitroom/nestjs-libraries/database/prisma/organizations/organization.repository';
import { NotificationService } from '@gitroom/nestjs-libraries/database/prisma/notifications/notification.service';
import { AddTeamMemberDto } from '@gitroom/nestjs-libraries/dtos/settings/add.team.member.dto';
import { AdminAddTeamMemberDto } from '@gitroom/nestjs-libraries/dtos/settings/admin.add.team.member.dto';
import { pricing } from '@gitroom/nestjs-libraries/database/prisma/subscriptions/pricing';
import { AuthService } from '@gitroom/helpers/auth/auth.service';
import dayjs from 'dayjs';
import { makeId } from '@gitroom/nestjs-libraries/services/make.is';
import {
  Organization,
  Provider,
  ShortLinkPreference,
  TeamInvite,
  TeamRole,
  User,
} from '@prisma/client';
import { capitalize, escape, uniq } from 'lodash';
import { TeamAccess } from '@gitroom/nestjs-libraries/user/creative.member';
import { UpdateTeamMemberDto } from '@gitroom/nestjs-libraries/dtos/settings/update.team.member.dto';
import { AutopostService } from '@gitroom/nestjs-libraries/database/prisma/autopost/autopost.service';

const INVITE_DAYS = 7;

export interface InviteByToken extends TeamAccess {
  id: string;
  orgId: string;
  organization: string;
  email: string | null;
  role: 'USER' | 'ADMIN';
  invitedBy: string | null;
  // false: a link from before the invitations were stored
  stored: boolean;
  // opened from the email, so the address is theirs
  proven: boolean;
}

type InviteState =
  | { invite: InviteByToken; problem?: undefined }
  | { invite?: undefined; problem: 'expired' | 'used' | 'not_found' };

@Injectable()
export class OrganizationService {
  constructor(
    private _organizationRepository: OrganizationRepository,
    private _notificationsService: NotificationService
  ) {}
  async createOrgAndUser(
    body: Omit<CreateOrgUserDto, 'providerToken'> & { providerId?: string },
    ip: string,
    userAgent: string
  ) {
    return this._organizationRepository.createOrgAndUser(
      body,
      this._notificationsService.hasEmailProvider(),
      ip,
      userAgent
    );
  }

  async getCount() {
    return this._organizationRepository.getCount();
  }

  async createMaxUser(
    id: string,
    name: string,
    saasName: string,
    email: string
  ) {
    return this._organizationRepository.createMaxUser(
      id,
      name,
      saasName,
      email
    );
  }

  async addUserToOrg(
    userId: string,
    id: string,
    orgId: string,
    role: 'USER' | 'ADMIN',
    invited?: Partial<TeamAccess>
  ) {
    // the invite can be older than its clients: don't join at all rather than
    // with more access than the invite had
    const access = await this.teamAccess(orgId, role, invited);
    if (!access) {
      return false as const;
    }

    return this._organizationRepository.addUserToOrg(
      userId,
      id,
      orgId,
      role,
      access
    );
  }

  // Only a USER can be a designer / content creator, and only they have
  // clients. false when a role or a client isn't one of the organization
  private async teamAccess(
    orgId: string,
    role: string,
    access?: Partial<TeamAccess>
  ): Promise<TeamAccess | false> {
    const teamRoles = uniq(access?.teamRoles || []);
    if (role !== 'USER' || !teamRoles.length) {
      return { teamRoles: [], customerIds: [] };
    }

    const customerIds = uniq(access?.customerIds || []);
    if (
      teamRoles.some((p) => !TeamRole[p]) ||
      (customerIds.length &&
        (await this._organizationRepository.countCustomers(
          orgId,
          customerIds
        )) !== customerIds.length)
    ) {
      return false;
    }

    return { teamRoles, customerIds };
  }

  private async validTeamAccess(
    orgId: string,
    role: string,
    body: Partial<TeamAccess>
  ) {
    const access = await this.teamAccess(orgId, role, body);
    if (!access) {
      throw new HttpException('Client not found', 400);
    }

    return access;
  }

  getMembers(orgId: string) {
    return this._organizationRepository.getMembers(orgId);
  }

  getOrgById(id: string) {
    return this._organizationRepository.getOrgById(id);
  }

  getOrgByIdWithSubscription(id: string) {
    return this._organizationRepository.getOrgByIdWithSubscription(id);
  }

  getAccountOverview(orgId: string) {
    return this._organizationRepository.getAccountOverview(orgId);
  }

  getOrgByApiKey(api: string) {
    return this._organizationRepository.getOrgByApiKey(api);
  }

  async canUseSuperAdminApi(orgId: string) {
    const [superAdmin, privilegedOther] = await Promise.all([
      this._organizationRepository.getSuperAdminUser(orgId),
      this._organizationRepository.getPrivilegedNonSuperAdminUser(orgId),
    ]);

    return !!superAdmin && !privilegedOther;
  }

  getUserOrg(id: string) {
    return this._organizationRepository.getUserOrg(id);
  }

  getOrgsByUserId(userId: string) {
    return this._organizationRepository.getOrgsByUserId(userId);
  }

  updateApiKey(orgId: string) {
    return this._organizationRepository.updateApiKey(orgId);
  }

  rotateApiKey(org: Organization) {
    this.assertAdmin(org, 'Only an admin can replace the API key');
    return this.updateApiKey(org.id);
  }

  // Only the super admin of the workspace, and never someone with the same
  // rights: viewing as a person can take rights away, not give any
  async getMemberToView(org: Organization, id: string) {
    // @ts-ignore
    if (org.users[0].role !== 'SUPERADMIN' || typeof id !== 'string') {
      return null;
    }
    return this._organizationRepository.getMemberToView(org.id, id);
  }

  createOrganization(userId: string, name: string) {
    return this._organizationRepository.createOrganization(userId, name);
  }

  renameOrganization(org: Organization, name: string) {
    this.assertAdmin(org, 'Only an admin can rename the workspace');
    return this._organizationRepository.renameOrganization(org.id, name);
  }

  async getLogo(orgId: string) {
    return {
      logo: (await this._organizationRepository.getLogo(orgId))?.logo || null,
    };
  }

  // The logo the clients see in reports and on the pages they open
  async setLogo(org: Organization, mediaId: string | null) {
    this.assertAdmin(org, 'Only an admin can change the logo');
    if (mediaId) {
      const picture = await this._organizationRepository.getPicture(
        org.id,
        mediaId
      );
      if (!picture) {
        throw new HttpException('This picture is not in your media', 400);
      }
      if (!/\.(png|jpe?g|webp|gif|avif)$/i.test(picture.path)) {
        throw new HttpException('Choose a picture for the logo', 400);
      }
    }
    return this._organizationRepository.setLogo(org.id, mediaId);
  }

  // The workspaces of someone. The admins also see how many channels it has,
  // it can only be deleted without any
  async getWorkspaces(userId: string) {
    const orgs = (await this.getOrgsByUserId(userId)).filter(
      (f) => !f.users[0].disabled
    );
    const counts = await this._organizationRepository.countChannels(
      orgs.filter((p) => p.users[0].role !== 'USER').map((p) => p.id)
    );
    return orgs.map((p) => {
      const count = counts.find((c) => c.id === p.id);
      return {
        id: p.id,
        name: p.name,
        users: p.users,
        subscription: p.subscription,
        ...(count ? { channels: count._count.Integration } : {}),
      };
    });
  }

  async deleteOrganization(userId: string, currentOrgId: string, id: string) {
    const org = (await this.getOrgsByUserId(userId)).find((p) => p.id === id);
    if (!org) {
      throw new HttpException('Workspace not found', 400);
    }
    if (org.users[0].role !== 'SUPERADMIN') {
      throw new HttpException('Only the owner can delete the workspace', 400);
    }
    if (id === currentOrgId) {
      throw new HttpException(
        'This workspace is open. Switch to another one first, then delete it',
        400
      );
    }
    // its owner can manage the server, see canManageInstance
    if ((await this._organizationRepository.getOldestOrganization())?.id === id) {
      throw new HttpException(
        'The first workspace of this server cannot be deleted',
        400
      );
    }
    const [count] = await this._organizationRepository.countChannels([id]);
    if (count._count.Integration) {
      throw new HttpException(
        'This workspace still has channels. Open it and remove its channels first',
        400
      );
    }
    if (process.env.STRIPE_PUBLISHABLE_KEY && org.subscription) {
      throw new HttpException(
        'This workspace still has a plan. Open it and cancel the plan first',
        400
      );
    }

    await this._organizationRepository.deleteOrganization(id);
    return { id };
  }

  getTeam(orgId: string) {
    return this._organizationRepository.getTeam(orgId);
  }

  async setStreak(organizationId: string, type: 'start' | 'end') {
    return this._organizationRepository.setStreak(organizationId, type);
  }

  async getLastPublishDate(organizationId: string) {
    return this._organizationRepository.getLastPublishDate(organizationId);
  }

  getOrgByCustomerId(customerId: string) {
    return this._organizationRepository.getOrgByCustomerId(customerId);
  }

  // checked here, without billing the policies let every member through
  private assertAdmin(
    org: Organization,
    message = 'Only an admin can manage the team'
  ) {
    // @ts-ignore
    if (org.users[0].role === 'USER') {
      throw new HttpException(message, 403);
    }
  }

  private inviteUrl(token: string) {
    return `${process.env.FRONTEND_URL}/join/${token}`;
  }

  private inviteExpiry() {
    return dayjs().add(INVITE_DAYS, 'day').toDate();
  }

  // false when it could not be sent: the invitation stays, with its link
  private async sendInvite(org: Organization, user: User, invite: TeamInvite) {
    const inviter = escape(
      user.name ? `${user.name} (${user.email})` : user.email
    );
    try {
      if (!this._notificationsService.hasEmailProvider()) {
        throw new Error('No email provider');
      }
      await this._notificationsService.sendEmail(
        invite.email!,
        `${user.name || user.email} invited you to join "${org.name}"`,
        `${inviter} has invited you to join the "${escape(
          org.name
        )}" team.<br /><a href="${this.inviteUrl(
          invite.emailToken
        )}">Accept the invitation</a> and choose a password to get started.<br />The link works for ${INVITE_DAYS} days, once.`
      );
      await this._organizationRepository.inviteEmailed(invite.id);
      return true;
    } catch (err) {
      console.error('The invitation could not be emailed', err);
      return false;
    }
  }

  async inviteTeamMember(
    org: Organization,
    user: User,
    body: AddTeamMemberDto
  ) {
    this.assertAdmin(org);
    const email = body.email?.trim().toLowerCase() || null;
    const access = await this.validTeamAccess(org.id, body.role, body);
    if (email) {
      if (await this._organizationRepository.isMember(org.id, email)) {
        throw new HttpException(`${email} is in the team already`, 400);
      }
      await this._organizationRepository.deleteInvites(org.id, { email });
    }

    const invite = await this._organizationRepository.createInvite(org.id, {
      ...access,
      email,
      role: body.role as 'USER' | 'ADMIN',
      invitedBy: user.name || user.email,
      expiresAt: this.inviteExpiry(),
    });
    return {
      url: this.inviteUrl(invite.token),
      emailed: body.sendEmail && (await this.sendInvite(org, user, invite)),
    };
  }

  async getTeamInvites(org: Organization) {
    this.assertAdmin(org);
    // the token of the email is never shown, it proves who opened it
    return (await this._organizationRepository.getInvites(org.id)).map((p) => ({
      id: p.id,
      email: p.email,
      role: p.role,
      teamRoles: p.teamRoles,
      customerIds: p.customerIds,
      createdAt: p.createdAt,
      expiresAt: p.expiresAt,
      expired: dayjs(p.expiresAt).isBefore(dayjs()),
      emailed: !!p.emailedAt,
      invitedBy: p.invitedBy,
      url: this.inviteUrl(p.token),
    }));
  }

  async resendTeamInvite(org: Organization, user: User, id: string) {
    this.assertAdmin(org);
    const invite = await this._organizationRepository.renewInvite(
      org.id,
      id,
      this.inviteExpiry()
    );
    if (!invite) {
      throw new HttpException('This invitation was accepted or cancelled', 400);
    }
    return {
      url: this.inviteUrl(invite.token),
      emailed: !!invite.email && (await this.sendInvite(org, user, invite)),
    };
  }

  async cancelTeamInvite(org: Organization, id: string) {
    this.assertAdmin(org);
    await this._organizationRepository.deleteInvites(org.id, { id });
    return { id };
  }

  async getInviteByToken(token: string): Promise<InviteState> {
    const invite = await this._organizationRepository.getInviteByToken(token);
    if (!invite || invite.organization.deletedAt) {
      return this.getSignedInvite(token);
    }
    if (invite.acceptedAt) {
      return { problem: 'used' };
    }
    if (dayjs(invite.expiresAt).isBefore(dayjs())) {
      return { problem: 'expired' };
    }
    return {
      invite: {
        id: invite.id,
        orgId: invite.organizationId,
        organization: invite.organization.name,
        email: invite.email,
        role: invite.role as 'USER' | 'ADMIN',
        teamRoles: invite.teamRoles,
        customerIds: invite.customerIds,
        invitedBy: invite.invitedBy,
        stored: true,
        proven: !!invite.email && token === invite.emailToken,
      },
    };
  }

  // links sent before the invitations were stored, everything is in the link
  private async getSignedInvite(token: string): Promise<InviteState> {
    let signed: any;
    try {
      signed = AuthService.verifyJWT(token);
    } catch (err) {
      return { problem: 'not_found' };
    }
    if (
      typeof signed?.orgId !== 'string' ||
      typeof signed.id !== 'string' ||
      !['USER', 'ADMIN'].includes(signed.role) ||
      !signed.timeLimit ||
      [signed.teamRoles, signed.customerIds].some(
        (p) => p !== undefined && !Array.isArray(p)
      )
    ) {
      return { problem: 'not_found' };
    }
    if (dayjs(signed.timeLimit).isBefore(dayjs())) {
      return { problem: 'expired' };
    }
    const [org, used] = await Promise.all([
      this._organizationRepository.getOrgById(signed.orgId),
      this._organizationRepository.isInviteUsed(signed.id),
    ]);
    if (!org || org.deletedAt || used) {
      return { problem: used ? 'used' : 'not_found' };
    }
    return {
      invite: {
        id: signed.id,
        orgId: org.id,
        organization: org.name,
        email: signed.email?.toLowerCase() || null,
        role: signed.role,
        teamRoles: signed.teamRoles || [],
        customerIds: signed.customerIds || [],
        invitedBy: null,
        stored: false,
        proven: false,
      },
    };
  }

  // how someone without a password signs in
  async getSocialLogin(email: string) {
    const user = (
      await this._organizationRepository.getUsersByEmail(email)
    ).find((p) => !p.deletedAt && p.providerName !== 'LOCAL');
    return user ? capitalize(user.providerName) : null;
  }

  // An invitation to an address is only for the person who has it
  isInviteFor(invite: InviteByToken, email: string) {
    return !invite.email || invite.email === email.toLowerCase();
  }

  // Uses the invitation once, and gives it back when joining fails
  private async useInvite<T>(invite: InviteByToken, join: () => Promise<T>) {
    if (
      invite.stored &&
      !(await this._organizationRepository.claimInvite(invite.id, true))
    ) {
      return false as const;
    }
    let joined: T | undefined;
    try {
      joined = await join();
    } finally {
      if (!joined && invite.stored) {
        await this._organizationRepository.claimInvite(invite.id, false);
      }
    }
    return joined || (false as const);
  }

  async joinByInvite(
    user: { id: string; email: string },
    invite: InviteByToken
  ): Promise<{ organizationId: string } | false> {
    if (!this.isInviteFor(invite, user.email)) {
      return false;
    }
    return this.useInvite(invite, async () => {
      const member = (await this.getOrgsByUserId(user.id)).find(
        (p) => p.id === invite.orgId
      );
      if (member) {
        // switched off with the plan, an invitation does not change that
        return !member.users[0].disabled && { organizationId: invite.orgId };
      }
      return this.addUserToOrg(
        user.id,
        invite.id,
        invite.orgId,
        invite.role,
        invite
      );
    });
  }

  // no company of their own, only the one that invited them
  async createInvitedUser(
    invite: InviteByToken,
    body: {
      email: string;
      name?: string;
      password?: string;
      provider: Provider;
      providerId?: string;
    },
    ip: string,
    userAgent: string
  ) {
    const access = await this.teamAccess(invite.orgId, invite.role, invite);
    if (!access) {
      return false as const;
    }
    return this.useInvite(invite, () =>
      this._organizationRepository.createUserInOrg(
        { ...access, id: invite.id, orgId: invite.orgId, role: invite.role },
        {
          ...body,
          activated:
            body.provider !== 'LOCAL' ||
            invite.proven ||
            !this._notificationsService.hasEmailProvider(),
        },
        ip,
        userAgent
      )
    );
  }

  async addTeamMemberByEmail(org: Organization, body: AdminAddTeamMemberDto) {
    const tier =
      // @ts-ignore
      org?.subscription?.subscriptionTier ||
      (!process.env.STRIPE_PUBLISHABLE_KEY ? 'ULTIMATE' : 'FREE');

    if (!pricing[tier].team_members) {
      throw new HttpException(
        'The organization plan does not include team members',
        400
      );
    }

    const users = await this._organizationRepository.getUsersByEmail(
      body.email
    );
    if (!users.length) {
      throw new HttpException('No QueueUp account found for this email', 400);
    }

    if (users.length > 1) {
      throw new HttpException(
        'Multiple accounts exist for this email (different login providers)',
        400
      );
    }

    const [user] = users;

    const userOrgs = await this._organizationRepository.getOrgsByUserId(
      user.id
    );
    if (userOrgs.some((current) => current.id === org.id)) {
      throw new HttpException(
        'User is already a member of this organization',
        400
      );
    }

    const added = await this._organizationRepository.addUserToOrg(
      user.id,
      makeId(5),
      org.id,
      body.role as 'USER' | 'ADMIN',
      await this.validTeamAccess(org.id, body.role, body)
    );

    if (!added) {
      throw new HttpException(
        'Could not add the user to the organization',
        400
      );
    }

    return { added: true };
  }

  async deleteTeamMember(org: Organization, user: User, userId: string) {
    this.assertAdmin(org);
    if (user.id === userId) {
      throw new HttpException('You cannot remove yourself', 400);
    }

    const userOrgs = await this._organizationRepository.getOrgsByUserId(userId);
    const findOrgToDelete = userOrgs.find((orgUser) => orgUser.id === org.id);
    if (!findOrgToDelete) {
      throw new HttpException('User is not part of this organization', 400);
    }

    // @ts-ignore
    const myRole = org.users[0].role;
    const userRole = findOrgToDelete.users[0].role;
    const myLevel = myRole === 'USER' ? 0 : myRole === 'ADMIN' ? 1 : 2;
    const userLevel = userRole === 'USER' ? 0 : userRole === 'ADMIN' ? 1 : 2;

    if (myLevel < userLevel) {
      throw new HttpException(
        'You do not have permission to remove this user',
        403
      );
    }

    return this._organizationRepository.deleteTeamMember(org.id, userId);
  }

  async updateTeamMember(
    org: Organization,
    user: User,
    userId: string,
    body: UpdateTeamMemberDto
  ) {
    this.assertAdmin(org);

    if (user.id === userId) {
      throw new HttpException('You cannot change your own role', 400);
    }

    const member = (
      await this._organizationRepository.getOrgsByUserId(userId)
    ).find((p) => p.id === org.id);
    if (!member) {
      throw new HttpException('User is not part of this organization', 400);
    }

    // an admin can change users and other admins, never the owner
    if (member.users[0].role === 'SUPERADMIN') {
      throw new HttpException('The owner cannot be changed', 403);
    }

    return this._organizationRepository.updateTeamMember(org.id, userId, {
      role: body.role,
      ...(await this.validTeamAccess(org.id, body.role, body)),
    });
  }

  disableOrEnableNonSuperAdminUsers(orgId: string, disable: boolean) {
    return this._organizationRepository.disableOrEnableNonSuperAdminUsers(
      orgId,
      disable
    );
  }

  getShortlinkPreference(orgId: string) {
    return this._organizationRepository.getShortlinkPreference(orgId);
  }

  updateShortlinkPreference(orgId: string, shortlink: ShortLinkPreference) {
    return this._organizationRepository.updateShortlinkPreference(
      orgId,
      shortlink
    );
  }

  async getLogsRetention(orgId: string) {
    return withDefaultLogsRetention(
      await this._organizationRepository.getLogsRetention(orgId)
    );
  }

  async updateLogsRetention(
    orgId: string,
    data: { activityRetentionDays?: number; errorRetentionDays?: number }
  ) {
    return withDefaultLogsRetention(
      await this._organizationRepository.updateLogsRetention(orgId, data)
    );
  }
}

// days the activity and error logs are kept when the organization didn't pick
export const DEFAULT_LOGS_RETENTION_DAYS = 90;

const withDefaultLogsRetention = (
  row: {
    activityRetentionDays: number | null;
    errorRetentionDays: number | null;
  } | null
) => ({
  activityRetentionDays:
    row?.activityRetentionDays ?? DEFAULT_LOGS_RETENTION_DAYS,
  errorRetentionDays: row?.errorRetentionDays ?? DEFAULT_LOGS_RETENTION_DAYS,
});
