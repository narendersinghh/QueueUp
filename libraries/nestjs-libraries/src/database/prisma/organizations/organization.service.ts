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
  ShortLinkPreference,
  TeamRole,
  User,
} from '@prisma/client';
import { uniq } from 'lodash';
import { TeamAccess } from '@gitroom/nestjs-libraries/user/creative.member';
import { UpdateTeamMemberDto } from '@gitroom/nestjs-libraries/dtos/settings/update.team.member.dto';
import { AutopostService } from '@gitroom/nestjs-libraries/database/prisma/autopost/autopost.service';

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

  async createMaxUser(id: string, name: string, saasName: string, email: string) {
    return this._organizationRepository.createMaxUser(id, name, saasName, email);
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

  async inviteTeamMember(org: Organization, user: User, body: AddTeamMemberDto) {
    const timeLimit = dayjs().add(2, 'day').format('YYYY-MM-DD HH:mm:ss');
    const id = makeId(5);
    const access = await this.validTeamAccess(org.id, body.role, body);
    // only the invite fields, the body can carry undeclared properties
    const url =
      process.env.FRONTEND_URL +
      `/?org=${AuthService.signJWT({
        email: body.email,
        role: body.role,
        orgId: org.id,
        timeLimit,
        id,
        ...(access.teamRoles.length ? access : {}),
      })}`;
    if (body.sendEmail) {
      const inviter = user.name
        ? `${user.name} (${user.email})`
        : user.email;
      await this._notificationsService.sendEmail(
        body.email,
        `${user.name || user.email} invited you to join "${org.name}"`,
        `${inviter} has invited you to join the "${org.name}" team.<br /><a href="${url}">Accept the invitation</a> to get started.<br />The link will expire in 2 days.`
      );
    }
    return { url };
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

  async deleteTeamMember(org: Organization, userId: string) {
    const userOrgs = await this._organizationRepository.getOrgsByUserId(userId);
    const findOrgToDelete = userOrgs.find((orgUser) => orgUser.id === org.id);
    if (!findOrgToDelete) {
      throw new Error('User is not part of this organization');
    }

    // @ts-ignore
    const myRole = org.users[0].role;
    const userRole = findOrgToDelete.users[0].role;
    const myLevel = myRole === 'USER' ? 0 : myRole === 'ADMIN' ? 1 : 2;
    const userLevel = userRole === 'USER' ? 0 : userRole === 'ADMIN' ? 1 : 2;

    if (myLevel < userLevel) {
      throw new Error('You do not have permission to delete this user');
    }

    return this._organizationRepository.deleteTeamMember(org.id, userId);
  }

  async updateTeamMember(
    org: Organization,
    user: User,
    userId: string,
    body: UpdateTeamMemberDto
  ) {
    // checked here too, without billing the policies let every member through
    // @ts-ignore
    if (org.users[0].role === 'USER') {
      throw new HttpException('Only an admin can change a team member', 403);
    }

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
