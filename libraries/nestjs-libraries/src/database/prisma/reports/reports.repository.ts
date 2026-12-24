import { PrismaRepository } from '@gitroom/nestjs-libraries/database/prisma/prisma.service';
import { Injectable } from '@nestjs/common';

export interface ReportScope {
  organizationId: string;
  customerId?: string;
  from: Date;
  to: Date;
}

@Injectable()
export class ReportsRepository {
  constructor(
    private _post: PrismaRepository<'post'>,
    private _integration: PrismaRepository<'integration'>,
    private _customer: PrismaRepository<'customer'>,
    private _organization: PrismaRepository<'organization'>
  ) {}

  getLogo(orgId: string) {
    return this._organization.model.organization.findUnique({
      where: {
        id: orgId,
      },
      select: {
        logo: {
          select: {
            path: true,
          },
        },
      },
    });
  }

  getCustomer(orgId: string, customerId: string) {
    return this._customer.model.customer.findFirst({
      where: {
        id: customerId,
        orgId,
        deletedAt: null,
      },
      select: {
        id: true,
        name: true,
      },
    });
  }

  // the channels of the client (or all), never their tokens
  getChannels(orgId: string, customerId?: string) {
    return this._integration.model.integration.findMany({
      where: {
        organizationId: orgId,
        deletedAt: null,
        ...(customerId ? { customerId } : {}),
      },
      orderBy: {
        name: 'asc',
      },
      select: {
        id: true,
        name: true,
        customName: true,
        picture: true,
        providerIdentifier: true,
        profile: true,
        disabled: true,
        customer: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });
  }

  // the posts of the month on the channels of the client, the first post of
  // each thread only (like the calendar)
  private scopeWhere(scope: ReportScope) {
    return {
      organizationId: scope.organizationId,
      deletedAt: null as Date | null,
      parentPostId: null as string | null,
      publishDate: {
        gte: scope.from,
        lt: scope.to,
      },
      integration: {
        organizationId: scope.organizationId,
        deletedAt: null as Date | null,
        ...(scope.customerId ? { customerId: scope.customerId } : {}),
      },
    };
  }

  getPosts(scope: ReportScope, take: number) {
    return this._post.model.post.findMany({
      where: this.scopeWhere(scope),
      orderBy: {
        publishDate: 'asc',
      },
      take,
      select: {
        id: true,
        group: true,
        content: true,
        publishDate: true,
        state: true,
        releaseURL: true,
        integrationId: true,
      },
    });
  }

  // the totals of every channel, counted even when the list is cut
  countPosts(scope: ReportScope) {
    return this._post.model.post.groupBy({
      by: ['integrationId', 'state'],
      where: this.scopeWhere(scope),
      _count: {
        _all: true,
      },
    });
  }
}
