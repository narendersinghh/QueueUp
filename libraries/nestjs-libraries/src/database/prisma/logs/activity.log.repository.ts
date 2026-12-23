import { PrismaRepository } from '@gitroom/nestjs-libraries/database/prisma/prisma.service';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

export interface CreateActivityLog {
  organizationId: string;
  userId?: string | null;
  category: string;
  action: string;
  summary: string;
  method?: string;
  path?: string;
  statusCode?: number;
  entityType?: string;
  entityId?: string;
  ip?: string;
  userAgent?: string;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class ActivityLogRepository {
  constructor(
    private _activityLog: PrismaRepository<'activityLog'>,
    private _organization: PrismaRepository<'organization'>,
    private _userOrganization: PrismaRepository<'userOrganization'>,
    private _integration: PrismaRepository<'integration'>
  ) {}

  createActivity(data: CreateActivityLog) {
    return this._activityLog.model.activityLog.create({
      data: {
        organizationId: data.organizationId,
        userId: data.userId || null,
        category: data.category,
        action: data.action,
        summary: data.summary,
        method: data.method,
        path: data.path,
        statusCode: data.statusCode,
        entityType: data.entityType,
        entityId: data.entityId,
        ip: data.ip,
        userAgent: data.userAgent,
        ...(data.metadata
          ? { metadata: data.metadata as Prisma.InputJsonValue }
          : {}),
      },
      select: {
        id: true,
      },
    });
  }

  // names only, used to write "for Instagram (apexsolar)" in the summary
  getIntegrationsNames(orgId: string, ids: string[]) {
    return this._integration.model.integration.findMany({
      where: {
        organizationId: orgId,
        id: {
          in: ids,
        },
      },
      select: {
        id: true,
        name: true,
        providerIdentifier: true,
      },
    });
  }

  getUserOrganizationsIds(userId: string) {
    return this._userOrganization.model.userOrganization.findMany({
      where: {
        userId,
        disabled: false,
        organization: {
          deletedAt: null,
        },
      },
      orderBy: {
        organization: {
          createdAt: 'asc',
        },
      },
      select: {
        organizationId: true,
      },
    });
  }

  getMembers(orgId: string) {
    return this._userOrganization.model.userOrganization.findMany({
      where: {
        organizationId: orgId,
      },
      select: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
      orderBy: {
        createdAt: 'asc',
      },
    });
  }

  getActivities(
    where: Prisma.ActivityLogWhereInput,
    skip: number,
    take: number
  ) {
    return this._activityLog.model.activityLog.findMany({
      where,
      skip,
      take,
      orderBy: {
        createdAt: 'desc',
      },
      select: {
        id: true,
        createdAt: true,
        category: true,
        action: true,
        summary: true,
        method: true,
        path: true,
        statusCode: true,
        entityType: true,
        entityId: true,
        ip: true,
        userAgent: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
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

  countActivities(where: Prisma.ActivityLogWhereInput) {
    return this._activityLog.model.activityLog.count({ where });
  }

  getOrganizationsWithActivityRetention() {
    return this._organization.model.organization.findMany({
      where: {
        activityRetentionDays: {
          not: null,
        },
      },
      select: {
        id: true,
        activityRetentionDays: true,
      },
    });
  }

  deleteOrganizationActivitiesBefore(orgId: string, before: Date) {
    return this._activityLog.model.activityLog.deleteMany({
      where: {
        organizationId: orgId,
        createdAt: {
          lt: before,
        },
      },
    });
  }

  deleteActivitiesBefore(before: Date, exceptOrgIds: string[]) {
    return this._activityLog.model.activityLog.deleteMany({
      where: {
        createdAt: {
          lt: before,
        },
        ...(exceptOrgIds.length
          ? { organizationId: { notIn: exceptOrgIds } }
          : {}),
      },
    });
  }
}
