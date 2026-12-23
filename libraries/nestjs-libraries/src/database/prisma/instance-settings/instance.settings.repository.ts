import { PrismaRepository } from '@gitroom/nestjs-libraries/database/prisma/prisma.service';
import { Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';

@Injectable()
export class InstanceSettingsRepository {
  constructor(
    private _instanceSetting: PrismaRepository<'instanceSetting'>,
    private _user: PrismaRepository<'user'>,
    private _organization: PrismaRepository<'organization'>,
    private _userOrganization: PrismaRepository<'userOrganization'>
  ) {}

  async getSetting(key: string) {
    return (
      await this._instanceSetting.model.instanceSetting.findUnique({
        where: { key },
        select: { value: true },
      })
    )?.value;
  }

  setSetting(key: string, value: string) {
    return this._instanceSetting.model.instanceSetting.upsert({
      where: { key },
      create: { key, value },
      update: { value },
      select: { key: true },
    });
  }

  async hasInstanceAdmin() {
    return !!(await this._user.model.user.findFirst({
      where: { isSuperAdmin: true, deletedAt: null },
      select: { id: true },
    }));
  }

  // Who hears about the server itself, each in the organization they see it in
  async getInstanceAdmins() {
    const oldest = (await this.hasInstanceAdmin())
      ? undefined
      : await this._organization.model.organization.findFirst({
          where: { deletedAt: null },
          orderBy: { createdAt: 'asc' },
          select: { id: true },
        });

    return this._userOrganization.model.userOrganization.findMany({
      where: {
        disabled: false,
        organization: { deletedAt: null },
        ...(oldest
          ? { organizationId: oldest.id, role: Role.SUPERADMIN }
          : { user: { isSuperAdmin: true, deletedAt: null } }),
      },
      distinct: ['userId'],
      orderBy: { createdAt: 'asc' },
      select: {
        organizationId: true,
        user: {
          select: { id: true, email: true, sendFailureEmails: true },
        },
      },
    });
  }

  // the super admin of the organization that was created first, the owner of
  // a self-hosted instance that never set an instance admin
  async isSuperAdminOfOldestOrganization(userId: string) {
    const oldest = await this._organization.model.organization.findFirst({
      where: { deletedAt: null },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });

    if (!oldest) {
      return false;
    }

    return !!(await this._userOrganization.model.userOrganization.findFirst({
      where: {
        userId,
        organizationId: oldest.id,
        role: Role.SUPERADMIN,
        disabled: false,
      },
      select: { id: true },
    }));
  }
}
