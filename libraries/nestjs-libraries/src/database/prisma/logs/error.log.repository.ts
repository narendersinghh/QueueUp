import { PrismaRepository } from '@gitroom/nestjs-libraries/database/prisma/prisma.service';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

export interface CreateErrorLog {
  organizationId?: string | null;
  userId?: string | null;
  source: string;
  level: string;
  message: string;
  stack?: string;
  url?: string;
  method?: string;
  statusCode?: number;
  platform?: string;
  fingerprint: string;
  extra?: Record<string, unknown>;
}

@Injectable()
export class ErrorLogRepository {
  constructor(
    private _errorLog: PrismaRepository<'errorLog'>,
    private _organization: PrismaRepository<'organization'>,
    private _userOrganization: PrismaRepository<'userOrganization'>
  ) {}

  getErrorByFingerprint(organizationId: string | null, fingerprint: string) {
    return this._errorLog.model.errorLog.findFirst({
      where: {
        organizationId,
        fingerprint,
      },
      select: {
        id: true,
      },
    });
  }

  createError(data: CreateErrorLog) {
    return this._errorLog.model.errorLog.create({
      data: {
        organizationId: data.organizationId || null,
        userId: data.userId || null,
        source: data.source,
        level: data.level,
        message: data.message,
        stack: data.stack,
        url: data.url,
        method: data.method,
        statusCode: data.statusCode,
        platform: data.platform,
        fingerprint: data.fingerprint,
        ...(data.extra ? { extra: data.extra as Prisma.InputJsonValue } : {}),
      },
      select: {
        id: true,
      },
    });
  }

  // a repeat: count it, keep the latest details and reopen it
  repeatError(id: string, data: CreateErrorLog) {
    return this._errorLog.model.errorLog.update({
      where: {
        id,
      },
      data: {
        count: {
          increment: 1,
        },
        lastSeen: new Date(),
        resolved: false,
        resolvedAt: null,
        resolvedById: null,
        level: data.level,
        message: data.message,
        ...(data.stack ? { stack: data.stack } : {}),
        ...(data.url ? { url: data.url } : {}),
        ...(data.method ? { method: data.method } : {}),
        ...(data.statusCode ? { statusCode: data.statusCode } : {}),
        ...(data.userId ? { userId: data.userId } : {}),
        ...(data.extra ? { extra: data.extra as Prisma.InputJsonValue } : {}),
      },
      select: {
        id: true,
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

  getErrors(where: Prisma.ErrorLogWhereInput, skip: number, take: number) {
    return this._errorLog.model.errorLog.findMany({
      where,
      skip,
      take,
      orderBy: {
        lastSeen: 'desc',
      },
      select: {
        id: true,
        source: true,
        level: true,
        message: true,
        stack: true,
        url: true,
        method: true,
        statusCode: true,
        platform: true,
        fingerprint: true,
        count: true,
        firstSeen: true,
        lastSeen: true,
        resolved: true,
        resolvedAt: true,
        extra: true,
        resolvedBy: {
          select: {
            id: true,
            name: true,
          },
        },
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        organization: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });
  }

  countErrors(where: Prisma.ErrorLogWhereInput) {
    return this._errorLog.model.errorLog.count({ where });
  }

  countErrorsBySource(where: Prisma.ErrorLogWhereInput) {
    return this._errorLog.model.errorLog.groupBy({
      by: ['source'],
      where,
      _count: {
        _all: true,
      },
    });
  }

  resolveErrors(where: Prisma.ErrorLogWhereInput, userId: string) {
    return this._errorLog.model.errorLog.updateMany({
      where,
      data: {
        resolved: true,
        resolvedAt: new Date(),
        resolvedById: userId,
      },
    });
  }

  reopenErrors(where: Prisma.ErrorLogWhereInput) {
    return this._errorLog.model.errorLog.updateMany({
      where,
      data: {
        resolved: false,
        resolvedAt: null,
        resolvedById: null,
      },
    });
  }

  deleteErrors(where: Prisma.ErrorLogWhereInput) {
    return this._errorLog.model.errorLog.deleteMany({ where });
  }

  getOrganizationsWithErrorRetention() {
    return this._organization.model.organization.findMany({
      where: {
        errorRetentionDays: {
          not: null,
        },
      },
      select: {
        id: true,
        errorRetentionDays: true,
      },
    });
  }

  deleteOrganizationErrorsBefore(orgId: string, before: Date) {
    return this._errorLog.model.errorLog.deleteMany({
      where: {
        organizationId: orgId,
        lastSeen: {
          lt: before,
        },
      },
    });
  }

  deleteErrorsBefore(before: Date, exceptOrgIds: string[]) {
    return this._errorLog.model.errorLog.deleteMany({
      where: {
        lastSeen: {
          lt: before,
        },
        ...(exceptOrgIds.length
          ? {
              OR: [
                { organizationId: null },
                { organizationId: { notIn: exceptOrgIds } },
              ],
            }
          : {}),
      },
    });
  }
}
