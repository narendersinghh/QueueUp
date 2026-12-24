import { PrismaRepository } from '@gitroom/nestjs-libraries/database/prisma/prisma.service';
import { Injectable } from '@nestjs/common';
import { PostReviewStatus } from '@prisma/client';

// what the agency sees of a link (the token included, to copy the link again)
const linkSelect = {
  id: true,
  token: true,
  from: true,
  to: true,
  expiresAt: true,
  revokedAt: true,
  createdAt: true,
  customer: {
    select: {
      id: true,
      name: true,
    },
  },
  _count: {
    select: {
      reviews: true,
    },
  },
};

const reviewSelect = {
  postGroup: true,
  status: true,
  comment: true,
  reviewerName: true,
  createdAt: true,
};

export interface ReviewLinkScope {
  organizationId: string;
  customerId: string | null;
  from: Date;
  to: Date;
}

@Injectable()
export class ReviewLinksRepository {
  constructor(
    private _reviewLink: PrismaRepository<'reviewLink'>,
    private _postReview: PrismaRepository<'postReview'>,
    private _post: PrismaRepository<'post'>,
    private _customer: PrismaRepository<'customer'>
  ) {}

  getLinks(orgId: string) {
    return this._reviewLink.model.reviewLink.findMany({
      where: {
        organizationId: orgId,
      },
      orderBy: {
        createdAt: 'desc',
      },
      take: 100,
      select: linkSelect,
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

  createLink(
    orgId: string,
    userId: string,
    data: {
      customerId: string | null;
      token: string;
      from: Date;
      to: Date;
      expiresAt: Date;
    }
  ) {
    return this._reviewLink.model.reviewLink.create({
      data: {
        organizationId: orgId,
        createdById: userId,
        customerId: data.customerId,
        token: data.token,
        from: data.from,
        to: data.to,
        expiresAt: data.expiresAt,
      },
      select: linkSelect,
    });
  }

  revokeLink(orgId: string, id: string) {
    return this._reviewLink.model.reviewLink.updateMany({
      where: {
        id,
        organizationId: orgId,
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });
  }

  getLinkByToken(token: string) {
    return this._reviewLink.model.reviewLink.findUnique({
      where: {
        token,
        organization: { deletedAt: null },
      },
      select: {
        id: true,
        organizationId: true,
        customerId: true,
        from: true,
        to: true,
        expiresAt: true,
        revokedAt: true,
        organization: {
          select: {
            name: true,
            logo: {
              select: {
                path: true,
              },
            },
          },
        },
        customer: {
          select: {
            name: true,
          },
        },
      },
    });
  }

  // the posts a link shows: the client's (or all) channels, not deleted,
  // scheduled or draft, in the range, the first post of each thread only
  private scopeWhere(scope: ReviewLinkScope) {
    return {
      organizationId: scope.organizationId,
      deletedAt: null as Date | null,
      parentPostId: null as string | null,
      state: {
        in: ['QUEUE' as const, 'DRAFT' as const],
      },
      publishDate: {
        gte: scope.from,
        lte: scope.to,
      },
      integration: {
        organizationId: scope.organizationId,
        deletedAt: null as Date | null,
        ...(scope.customerId ? { customerId: scope.customerId } : {}),
      },
    };
  }

  getScopePosts(scope: ReviewLinkScope) {
    return this._post.model.post.findMany({
      where: this.scopeWhere(scope),
      orderBy: {
        publishDate: 'asc',
      },
      take: 500,
      select: {
        id: true,
        group: true,
        content: true,
        image: true,
        publishDate: true,
        state: true,
        integration: {
          select: {
            name: true,
            picture: true,
            providerIdentifier: true,
            profile: true,
          },
        },
      },
    });
  }

  async isGroupInScope(scope: ReviewLinkScope, group: string) {
    return !!(await this._post.model.post.findFirst({
      where: {
        ...this.scopeWhere(scope),
        group,
      },
      select: {
        id: true,
      },
    }));
  }

  // the comments / thread items under the first posts
  getThreadPosts(orgId: string, groups: string[]) {
    return this._post.model.post.findMany({
      where: {
        organizationId: orgId,
        group: {
          in: groups,
        },
        deletedAt: null,
        parentPostId: {
          not: null,
        },
      },
      select: {
        id: true,
        parentPostId: true,
        content: true,
        image: true,
      },
    });
  }

  getCalendarGroups(orgId: string, startDate: Date, endDate: Date) {
    return this._post.model.post.findMany({
      where: {
        organizationId: orgId,
        deletedAt: null,
        parentPostId: null,
        publishDate: {
          gte: startDate,
          lte: endDate,
        },
      },
      distinct: ['group'],
      select: {
        group: true,
      },
    });
  }

  // the last edit of each group, a decision older than it is outdated
  getGroupsLastUpdate(orgId: string, groups: string[]) {
    return this._post.model.post.groupBy({
      by: ['group'],
      where: {
        organizationId: orgId,
        group: {
          in: groups,
        },
        deletedAt: null,
      },
      _max: {
        updatedAt: true,
      },
    });
  }

  // the latest decision of each group, of one link or of any link
  getLatestReviews(orgId: string, groups: string[], reviewLinkId?: string) {
    return this._postReview.model.postReview.findMany({
      where: {
        organizationId: orgId,
        postGroup: {
          in: groups,
        },
        ...(reviewLinkId ? { reviewLinkId } : {}),
      },
      orderBy: {
        createdAt: 'desc',
      },
      distinct: ['postGroup'],
      select: reviewSelect,
    });
  }

  createReview(data: {
    reviewLinkId: string;
    organizationId: string;
    postGroup: string;
    status: PostReviewStatus;
    comment: string | null;
    reviewerName: string | null;
  }) {
    return this._postReview.model.postReview.create({
      data,
      select: reviewSelect,
    });
  }
}
