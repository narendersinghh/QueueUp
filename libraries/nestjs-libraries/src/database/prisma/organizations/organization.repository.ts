import { PrismaRepository } from '@gitroom/nestjs-libraries/database/prisma/prisma.service';
import {
  Provider,
  Role,
  ShortLinkPreference,
  SubscriptionTier,
} from '@prisma/client';
import { Injectable } from '@nestjs/common';
import { wasOnline } from '@gitroom/nestjs-libraries/database/prisma/users/users.repository';
import { AuthService } from '@gitroom/helpers/auth/auth.service';
import { CreateOrgUserDto } from '@gitroom/nestjs-libraries/dtos/auth/create.org.user.dto';
import { makeId } from '@gitroom/nestjs-libraries/services/make.is';
import { TeamAccess } from '@gitroom/nestjs-libraries/user/creative.member';
import { makeSecureId } from '@gitroom/nestjs-libraries/services/make.secure.id';

@Injectable()
export class OrganizationRepository {
  constructor(
    private _organization: PrismaRepository<'organization'>,
    private _userOrg: PrismaRepository<'userOrganization'>,
    private _user: PrismaRepository<'user'>,
    private _customer: PrismaRepository<'customer'>,
    private _teamInvite: PrismaRepository<'teamInvite'>,
    private _media: PrismaRepository<'media'>
  ) {}

  createMaxUser(id: string, name: string, saasName: string, email: string) {
    return this._organization.model.organization.create({
      select: {
        id: true,
        apiKey: true,
      },
      data: {
        name: name ? `${name}###${id}` : `Unnamed User###${id}`,
        apiKey: AuthService.fixedEncryption(makeSecureId(20)),
        isTrailing: false,
        subscription: {
          create: {
            totalChannels: 1000000,
            subscriptionTier: 'ULTIMATE',
            isLifetime: true,
            period: 'YEARLY',
          },
        },
        users: {
          create: {
            role: Role.SUPERADMIN,
            user: {
              create: {
                activated: true,
                email: email
                  ? email.split('@').join(`+${saasName}@`)
                  : `${saasName}+` + makeId(10) + '@example.com',
                name: name ? `${name}###${id}` : `Unnamed User###${id}`,
                providerName: 'LOCAL',
                password: AuthService.hashPassword(makeSecureId(500)),
                timezone: 0,
              },
            },
          },
        },
      },
    });
  }

  getOrgByApiKey(api: string) {
    return this._organization.model.organization.findFirst({
      where: {
        apiKey: api,
        deletedAt: null,
      },
      include: {
        subscription: {
          select: {
            subscriptionTier: true,
            totalChannels: true,
            isLifetime: true,
          },
        },
      },
    });
  }

  getCount() {
    return this._organization.model.organization.count();
  }

  getSuperAdminUser(orgId: string) {
    return this._userOrg.model.userOrganization.findFirst({
      where: {
        organizationId: orgId,
        disabled: false,
        user: {
          isSuperAdmin: true,
          deletedAt: null,
        },
      },
    });
  }

  getPrivilegedNonSuperAdminUser(orgId: string) {
    return this._userOrg.model.userOrganization.findFirst({
      where: {
        organizationId: orgId,
        disabled: false,
        role: {
          in: [Role.SUPERADMIN, Role.ADMIN],
        },
        user: {
          isSuperAdmin: false,
          deletedAt: null,
        },
      },
    });
  }

  getUserOrg(id: string) {
    return this._userOrg.model.userOrganization.findFirst({
      where: {
        id,
      },
      select: {
        user: true,
        organization: {
          include: {
            users: {
              select: {
                id: true,
                disabled: true,
                role: true,
                teamRoles: true,
                customerIds: true,
                userId: true,
              },
            },
            subscription: {
              select: {
                subscriptionTier: true,
                totalChannels: true,
                isLifetime: true,
              },
            },
          },
        },
      },
    });
  }

  // a member someone above them can look through the eyes of
  getMemberToView(orgId: string, id: string) {
    return this._userOrg.model.userOrganization.findFirst({
      where: {
        id,
        organizationId: orgId,
        disabled: false,
        role: { not: Role.SUPERADMIN },
        user: { activated: true, deletedAt: null, isSuperAdmin: false },
      },
      select: {
        disabled: true,
        role: true,
        teamRoles: true,
        customerIds: true,
        user: true,
      },
    });
  }

  getImpersonateUser(name: string) {
    return this._userOrg.model.userOrganization.findMany({
      where: {
        OR: [
          {
            organizationId: {
              contains: name,
            },
          },
          {
            organization: {
              OR: [
                {
                  paymentId: {
                    equals: name,
                  },
                },
                {
                  subscription: {
                    identifier: {
                      equals: name,
                    },
                  },
                },
                {
                  Integration: {
                    some: {
                      id: name,
                    },
                  },
                },
                {
                  post: {
                    some: {
                      id: name,
                    },
                  },
                },
              ],
            },
          },
          {
            user: {
              OR: [
                {
                  name: {
                    contains: name,
                    mode: 'insensitive',
                  },
                },
                {
                  email: {
                    contains: name,
                    mode: 'insensitive',
                  },
                },
                {
                  id: {
                    contains: name,
                  },
                },
              ],
            },
          },
        ],
      },
      select: {
        id: true,
        role: true,
        disabled: true,
        organization: {
          select: {
            id: true,
            name: true,
            paymentId: true,
            deletedAt: true,
            subscription: {
              select: {
                subscriptionTier: true,
                identifier: true,
                isLifetime: true,
                period: true,
                cancelAt: true,
              },
            },
          },
        },
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            activated: true,
            providerName: true,
            deletedAt: true,
          },
        },
      },
    });
  }

  updateApiKey(orgId: string) {
    return this._organization.model.organization.update({
      where: {
        id: orgId,
      },
      data: {
        apiKey: AuthService.fixedEncryption(makeSecureId(20)),
      },
    });
  }

  async getOrgsByUserId(userId: string) {
    return this._organization.model.organization.findMany({
      where: {
        deletedAt: null,
        users: {
          some: {
            userId,
          },
        },
      },
      // the first one is opened when none is selected, never a newer one
      orderBy: {
        createdAt: 'asc',
      },
      include: {
        users: {
          where: {
            userId,
          },
          select: {
            disabled: true,
            role: true,
            teamRoles: true,
            customerIds: true,
          },
        },
        subscription: {
          select: {
            subscriptionTier: true,
            totalChannels: true,
            isLifetime: true,
            createdAt: true,
          },
        },
      },
    });
  }

  async getOrgById(id: string) {
    return this._organization.model.organization.findUnique({
      where: {
        id,
      },
    });
  }

  getOrgByIdWithSubscription(id: string) {
    return this._organization.model.organization.findUnique({
      where: {
        id,
      },
      include: {
        subscription: {
          select: {
            subscriptionTier: true,
            totalChannels: true,
            isLifetime: true,
            createdAt: true,
          },
        },
      },
    });
  }

  async getAccountOverview(orgId: string) {
    const [organization, members] = await Promise.all([
      this._organization.model.organization.findUnique({
        where: {
          id: orgId,
        },
        select: {
          id: true,
          name: true,
          createdAt: true,
          deletedAt: true,
          allowTrial: true,
          isTrailing: true,
          subscription: {
            select: {
              subscriptionTier: true,
              period: true,
              identifier: true,
              totalChannels: true,
              isLifetime: true,
              cancelAt: true,
              createdAt: true,
              updatedAt: true,
              deletedAt: true,
            },
          },
        },
      }),
      this._userOrg.model.userOrganization.findMany({
        where: {
          organizationId: orgId,
        },
        orderBy: {
          createdAt: 'asc',
        },
        select: {
          role: true,
          disabled: true,
          createdAt: true,
          user: {
            select: {
              id: true,
              email: true,
              activated: true,
              providerName: true,
              lastOnline: true,
              createdAt: true,
            },
          },
        },
      }),
    ]);

    if (!organization) {
      return null;
    }

    const owner = members.find((member) => member.role === Role.SUPERADMIN);
    const lastOnlineMax = members.reduce<Date | null>(
      (latest, member) =>
        !latest || member.user.lastOnline > latest
          ? member.user.lastOnline
          : latest,
      null
    );

    return {
      organization: {
        id: organization.id,
        name: organization.name,
        createdAt: organization.createdAt,
        deletedAt: organization.deletedAt,
        allowTrial: organization.allowTrial,
        isTrailing: organization.isTrailing,
      },
      subscription: organization.subscription || null,
      owner: owner
        ? {
            ...owner.user,
            role: owner.role,
            memberSince: owner.createdAt,
          }
        : null,
      users: {
        total: members.length,
        activated: members.filter((member) => member.user.activated).length,
        disabled: members.filter((member) => member.disabled).length,
        lastOnlineMax,
      },
    };
  }

  getUsersByEmail(email: string) {
    return this._user.model.user.findMany({
      where: {
        email,
      },
    });
  }

  private async canAddMembers(orgId: string) {
    const checkForSubscription =
      await this._organization.model.organization.findFirst({
        where: {
          id: orgId,
        },
        select: {
          subscription: true,
        },
      });

    return !(
      process.env.STRIPE_PUBLISHABLE_KEY &&
      checkForSubscription?.subscription?.subscriptionTier ===
        SubscriptionTier.STANDARD
    );
  }

  async addUserToOrg(
    userId: string,
    id: string,
    orgId: string,
    role: 'USER' | 'ADMIN',
    access?: TeamAccess
  ) {
    const checkIfInviteExists = await this._user.model.user.findFirst({
      where: {
        inviteId: id,
      },
    });

    if (checkIfInviteExists) {
      return false;
    }

    const checkIfMemberExists =
      await this._userOrg.model.userOrganization.findFirst({
        where: {
          userId,
          organizationId: orgId,
        },
      });

    if (checkIfMemberExists) {
      return false;
    }

    if (!(await this.canAddMembers(orgId))) {
      return false;
    }

    const create = await this._userOrg.model.userOrganization.create({
      data: {
        role,
        userId,
        organizationId: orgId,
        ...(access || {}),
      },
    });

    await this._user.model.user.update({
      where: {
        id: userId,
      },
      data: {
        inviteId: id,
      },
    });

    return create;
  }

  // someone invited: a member of that organization, without one of their own
  async createUserInOrg(
    invite: TeamAccess & { id: string; orgId: string; role: 'USER' | 'ADMIN' },
    body: {
      email: string;
      name?: string;
      password?: string;
      provider: Provider;
      providerId?: string;
      activated: boolean;
    },
    ip: string,
    userAgent: string
  ) {
    if (!(await this.canAddMembers(invite.orgId))) {
      return false as const;
    }

    return this._user.model.user.create({
      data: {
        activated: body.activated,
        email: body.email,
        name: body.name,
        password: body.password ? AuthService.hashPassword(body.password) : '',
        providerName: body.provider,
        providerId: body.providerId || '',
        inviteId: invite.id,
        timezone: 0,
        ip,
        agent: userAgent,
        organizations: {
          create: {
            organizationId: invite.orgId,
            role: invite.role,
            teamRoles: invite.teamRoles,
            customerIds: invite.customerIds,
          },
        },
      },
    });
  }

  isMember(orgId: string, email: string) {
    return this._userOrg.model.userOrganization.findFirst({
      where: {
        organizationId: orgId,
        user: {
          email: { equals: email, mode: 'insensitive' },
          deletedAt: null,
        },
      },
      select: { id: true },
    });
  }

  createInvite(
    orgId: string,
    invite: TeamAccess & {
      email: string | null;
      role: 'USER' | 'ADMIN';
      invitedBy: string;
      expiresAt: Date;
    }
  ) {
    return this._teamInvite.model.teamInvite.create({
      data: {
        ...invite,
        organizationId: orgId,
        token: makeSecureId(32),
        emailToken: makeSecureId(32),
      },
    });
  }

  getInvites(orgId: string) {
    return this._teamInvite.model.teamInvite.findMany({
      where: { organizationId: orgId, acceptedAt: null },
      orderBy: { createdAt: 'desc' },
    });
  }

  getInviteByToken(token: string) {
    return this._teamInvite.model.teamInvite.findFirst({
      where: { OR: [{ token }, { emailToken: token }] },
      include: { organization: { select: { name: true, deletedAt: true } } },
    });
  }

  isInviteUsed(inviteId: string) {
    return this._user.model.user.findFirst({
      where: { inviteId },
      select: { id: true },
    });
  }

  async renewInvite(orgId: string, id: string, expiresAt: Date) {
    const invite = await this._teamInvite.model.teamInvite.findFirst({
      where: { id, organizationId: orgId, acceptedAt: null },
    });
    return (
      invite &&
      this._teamInvite.model.teamInvite.update({
        where: { id },
        data: { expiresAt },
      })
    );
  }

  inviteEmailed(id: string) {
    return this._teamInvite.model.teamInvite.update({
      where: { id },
      data: { emailedAt: new Date() },
    });
  }

  // the older ones to the same person, or the one that was cancelled
  deleteInvites(orgId: string, which: { id: string } | { email: string }) {
    return this._teamInvite.model.teamInvite.deleteMany({
      where: {
        organizationId: orgId,
        acceptedAt: null,
        ...('id' in which
          ? { id: which.id }
          : { email: { equals: which.email, mode: 'insensitive' } }),
      },
    });
  }

  // true for the first one only: an invitation works once
  async claimInvite(id: string, claim: boolean) {
    const { count } = await this._teamInvite.model.teamInvite.updateMany({
      where: { id, ...(claim ? { acceptedAt: null } : {}) },
      data: { acceptedAt: claim ? new Date() : null },
    });
    return !!count;
  }

  async createOrgAndUser(
    body: Omit<CreateOrgUserDto, 'providerToken'> & { providerId?: string },
    hasEmail: boolean,
    ip: string,
    userAgent: string
  ) {
    return this._organization.model.organization.create({
      data: {
        name: body.company,
        apiKey: AuthService.fixedEncryption(makeSecureId(20)),
        allowTrial: true,
        isTrailing: true,
        users: {
          create: {
            role: Role.SUPERADMIN,
            user: {
              create: {
                activated: body.provider !== 'LOCAL' || !hasEmail,
                email: body.email,
                password: body.password
                  ? AuthService.hashPassword(body.password)
                  : '',
                providerName: body.provider,
                providerId: body.providerId || '',
                timezone: 0,
                ip,
                agent: userAgent,
              },
            },
          },
        },
      },
      select: {
        id: true,
        users: {
          select: {
            user: true,
          },
        },
      },
    });
  }

  // Another workspace for someone who has an account. Without a plan and
  // without a trial: with billing it starts on the free plan
  createOrganization(userId: string, name: string) {
    return this._organization.model.organization.create({
      data: {
        name,
        apiKey: AuthService.fixedEncryption(makeSecureId(20)),
        users: {
          create: {
            role: Role.SUPERADMIN,
            user: {
              connect: {
                id: userId,
              },
            },
          },
        },
      },
      select: {
        id: true,
        name: true,
      },
    });
  }

  renameOrganization(orgId: string, name: string) {
    return this._organization.model.organization.update({
      where: {
        id: orgId,
      },
      data: {
        name,
      },
      select: {
        id: true,
        name: true,
      },
    });
  }

  getLogo(orgId: string) {
    return this._organization.model.organization.findUnique({
      where: {
        id: orgId,
      },
      select: {
        logo: {
          select: {
            id: true,
            path: true,
          },
        },
      },
    });
  }

  setLogo(orgId: string, logoId: string | null) {
    return this._organization.model.organization.update({
      where: {
        id: orgId,
      },
      data: {
        logoId,
      },
      select: {
        id: true,
        logo: {
          select: {
            id: true,
            path: true,
          },
        },
      },
    });
  }

  // a picture of the media library of the workspace
  getPicture(orgId: string, id: string) {
    return this._media.model.media.findFirst({
      where: {
        id,
        organizationId: orgId,
        deletedAt: null,
      },
      select: {
        id: true,
        path: true,
      },
    });
  }

  countChannels(orgIds: string[]) {
    return this._organization.model.organization.findMany({
      where: {
        id: {
          in: orgIds,
        },
      },
      select: {
        id: true,
        _count: {
          select: {
            Integration: {
              where: {
                deletedAt: null,
              },
            },
          },
        },
      },
    });
  }

  getOldestOrganization() {
    return this._organization.model.organization.findFirst({
      where: {
        deletedAt: null,
      },
      orderBy: {
        createdAt: 'asc',
      },
      select: {
        id: true,
      },
    });
  }

  getOrgByCustomerId(customerId: string) {
    return this._organization.model.organization.findFirst({
      where: {
        paymentId: customerId,
      },
    });
  }

  async setStreak(organizationId: string, type: 'start' | 'end') {
    try {
      await this._organization.model.organization.update({
        where: {
          id: organizationId,
          ...(type === 'start'
            ? {
                streakSince: null,
              }
            : {}),
        },
        data: {
          ...(type === 'end' ? { streakSince: null } : {}),
          ...(type === 'start' ? { streakSince: new Date() } : {}),
        },
      });
    } catch (err) {}
  }

  async getLastPublishDate(organizationId: string) {
    // Still publishing, or about to: a post scheduled exactly a day after the
    // previous one must not end the streak
    const lookahead = Date.now() + 5 * 60 * 1000;
    const [org, recurring] = await Promise.all([
      this._organization.model.organization.findUnique({
        where: {
          id: organizationId,
        },
        select: {
          post: {
            where: {
              deletedAt: null,
              parentPostId: null,
              intervalInDays: null,
              OR: [
                { state: 'PUBLISHED' },
                { state: 'QUEUE', publishDate: { lte: new Date(lookahead) } },
              ],
            },
            orderBy: {
              publishDate: 'desc',
            },
            take: 1,
            select: {
              publishDate: true,
            },
          },
        },
      }),
      // Recurring posts keep their first publishDate and are republished on
      // the interval grid, count their latest occurrence instead
      this._organization.model.organization.findUnique({
        where: {
          id: organizationId,
        },
        select: {
          post: {
            where: {
              deletedAt: null,
              parentPostId: null,
              intervalInDays: { not: null },
              state: { in: ['PUBLISHED', 'QUEUE'] },
              publishDate: { lte: new Date(lookahead) },
            },
            select: {
              publishDate: true,
              intervalInDays: true,
            },
          },
        },
      }),
    ]);

    const dates = [
      ...(org?.post || []).map((p) => p.publishDate.getTime()),
      ...(recurring?.post || []).map((p) => {
        const first = p.publishDate.getTime();
        const interval = p.intervalInDays * 24 * 60 * 60 * 1000;
        return first + Math.floor((lookahead - first) / interval) * interval;
      }),
    ];

    // Never in the future, the streak workflow sleeps until a day after it
    return dates.length ? Math.min(Math.max(...dates), Date.now()) : null;
  }

  async getTeam(orgId: string) {
    const team = await this._organization.model.organization.findUnique({
      where: {
        id: orgId,
      },
      select: {
        users: {
          orderBy: {
            createdAt: 'asc',
          },
          select: {
            id: true,
            role: true,
            teamRoles: true,
            customerIds: true,
            user: {
              select: {
                email: true,
                id: true,
                name: true,
                activated: true,
                createdAt: true,
                lastOnline: true,
                sendSuccessEmails: true,
                sendFailureEmails: true,
                sendStreakEmails: true,
              },
            },
          },
        },
      },
    });

    return (
      team && {
        ...team,
        users: team.users.map(({ user: { createdAt, ...user }, ...member }) => ({
          ...member,
          user: {
            ...user,
            lastOnline: wasOnline({ createdAt, lastOnline: user.lastOnline })
              ? user.lastOnline
              : null,
          },
        })),
      }
    );
  }

  getAllUsersOrgs(orgId: string) {
    return this._organization.model.organization.findUnique({
      where: {
        id: orgId,
      },
      select: {
        users: {
          select: {
            role: true,
            teamRoles: true,
            user: {
              select: {
                email: true,
                id: true,
                sendSuccessEmails: true,
                sendFailureEmails: true,
              },
            },
          },
        },
      },
    });
  }

  // the active members, for the creatives and their notifications
  getMembers(orgId: string) {
    return this._userOrg.model.userOrganization.findMany({
      where: {
        organizationId: orgId,
        disabled: false,
        user: {
          deletedAt: null,
          activated: true,
        },
      },
      orderBy: {
        createdAt: 'asc',
      },
      select: {
        role: true,
        teamRoles: true,
        customerIds: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            sendSuccessEmails: true,
            picture: {
              select: {
                path: true,
              },
            },
          },
        },
      },
    });
  }

  // clients that were deleted count too, a member can still be assigned to them
  countCustomers(orgId: string, customerIds: string[]) {
    return this._customer.model.customer.count({
      where: {
        orgId,
        id: {
          in: customerIds,
        },
      },
    });
  }

  updateTeamMember(
    orgId: string,
    userId: string,
    data: TeamAccess & { role: Role }
  ) {
    return this._userOrg.model.userOrganization.update({
      where: {
        userId_organizationId: {
          userId,
          organizationId: orgId,
        },
      },
      data,
      select: {
        role: true,
        teamRoles: true,
        customerIds: true,
      },
    });
  }

  deleteOrganization(orgId: string) {
    return this._organization.model.organization.update({
      where: {
        id: orgId,
      },
      data: {
        deletedAt: new Date(),
      },
    });
  }

  async deleteTeamMember(orgId: string, userId: string) {
    return this._userOrg.model.userOrganization.delete({
      where: {
        userId_organizationId: {
          userId,
          organizationId: orgId,
        },
      },
    });
  }

  disableOrEnableNonSuperAdminUsers(orgId: string, disable: boolean) {
    return this._userOrg.model.userOrganization.updateMany({
      where: {
        organizationId: orgId,
        role: {
          not: Role.SUPERADMIN,
        },
      },
      data: {
        disabled: disable,
      },
    });
  }

  getShortlinkPreference(orgId: string) {
    return this._organization.model.organization.findUnique({
      where: {
        id: orgId,
      },
      select: {
        shortlink: true,
      },
    });
  }

  updateShortlinkPreference(orgId: string, shortlink: ShortLinkPreference) {
    return this._organization.model.organization.update({
      where: {
        id: orgId,
      },
      data: {
        shortlink,
      },
    });
  }

  getLogsRetention(orgId: string) {
    return this._organization.model.organization.findUnique({
      where: {
        id: orgId,
      },
      select: {
        activityRetentionDays: true,
        errorRetentionDays: true,
      },
    });
  }

  updateLogsRetention(
    orgId: string,
    data: { activityRetentionDays?: number; errorRetentionDays?: number }
  ) {
    return this._organization.model.organization.update({
      where: {
        id: orgId,
      },
      data: {
        ...(data.activityRetentionDays !== undefined
          ? { activityRetentionDays: data.activityRetentionDays }
          : {}),
        ...(data.errorRetentionDays !== undefined
          ? { errorRetentionDays: data.errorRetentionDays }
          : {}),
      },
      select: {
        activityRetentionDays: true,
        errorRetentionDays: true,
      },
    });
  }
}
