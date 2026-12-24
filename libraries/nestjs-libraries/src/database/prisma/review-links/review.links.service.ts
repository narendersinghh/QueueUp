import {
  BadRequestException,
  GoneException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import dayjs from 'dayjs';
import { ReviewLinksRepository } from '@gitroom/nestjs-libraries/database/prisma/review-links/review.links.repository';
import { ActivityLogService } from '@gitroom/nestjs-libraries/database/prisma/logs/activity.log.service';
import {
  CreateReviewLinkDto,
  PostReviewDecisionDto,
  ReviewDecisionsQueryDto,
} from '@gitroom/nestjs-libraries/dtos/review-links/review.links.dto';

const DEFAULT_EXPIRES_IN_DAYS = 14;
const MAX_RANGE_DAYS = 92;

type ReviewLinkStatus = 'active' | 'expired' | 'revoked';

const linkStatus = (link: {
  revokedAt: Date | null;
  expiresAt: Date;
}): ReviewLinkStatus =>
  link.revokedAt
    ? 'revoked'
    : link.expiresAt.getTime() <= Date.now()
    ? 'expired'
    : 'active';

export const isWebPath = (path: unknown) =>
  typeof path === 'string' && /^(https?:\/\/|\/(?!\/))/i.test(path);

// only the address of each media, as the public preview (/p/:id) shows it
const publicMedia = (image: string | null) => {
  try {
    const list = JSON.parse(image || '[]');
    return (Array.isArray(list) ? list : [])
      // only web addresses, a stored javascript: path would run on click
      .filter((m: any) => isWebPath(m?.path))
      .map((m: any) => ({
        path: m.path as string,
        ...(isWebPath(m.thumbnail)
          ? { thumbnail: m.thumbnail as string }
          : {}),
        ...(typeof m.alt === 'string' && m.alt ? { alt: m.alt as string } : {}),
      }));
  } catch (err) {
    return [];
  }
};

@Injectable()
export class ReviewLinksService {
  constructor(
    private _reviewLinksRepository: ReviewLinksRepository,
    private _activityLogService: ActivityLogService
  ) {}

  async getLinks(orgId: string) {
    return (await this._reviewLinksRepository.getLinks(orgId)).map(
      ({ _count, ...link }) => ({
        ...link,
        status: linkStatus(link),
        decisions: _count.reviews,
      })
    );
  }

  async createLink(orgId: string, userId: string, body: CreateReviewLinkDto) {
    const from = dayjs(body.from);
    const to = dayjs(body.to);
    if (!from.isValid() || !to.isValid() || !to.isAfter(from)) {
      throw new BadRequestException(
        'The end of the range must be after its start'
      );
    }

    if (to.diff(from, 'day', true) > MAX_RANGE_DAYS) {
      throw new BadRequestException(
        `A review link can cover up to ${MAX_RANGE_DAYS} days`
      );
    }

    if (
      body.customerId &&
      !(await this._reviewLinksRepository.getCustomer(orgId, body.customerId))
    ) {
      throw new BadRequestException('Client not found');
    }

    const { _count, ...link } = await this._reviewLinksRepository.createLink(
      orgId,
      userId,
      {
        customerId: body.customerId || null,
        token: randomBytes(24).toString('base64url'),
        from: from.toDate(),
        to: to.toDate(),
        expiresAt: dayjs()
          .add(body.expiresInDays || DEFAULT_EXPIRES_IN_DAYS, 'day')
          .toDate(),
      }
    );

    return { ...link, status: linkStatus(link), decisions: _count.reviews };
  }

  async revokeLink(orgId: string, id: string) {
    const { count } = await this._reviewLinksRepository.revokeLink(orgId, id);
    return { success: count > 0 };
  }

  // a decision is outdated when the post changed after it
  private async latestDecisions(
    orgId: string,
    groups: string[],
    reviewLinkId?: string
  ) {
    if (!groups.length) {
      return new Map<string, any>();
    }

    const [reviews, updates] = await Promise.all([
      this._reviewLinksRepository.getLatestReviews(orgId, groups, reviewLinkId),
      this._reviewLinksRepository.getGroupsLastUpdate(orgId, groups),
    ]);

    const lastUpdate = new Map(updates.map((p) => [p.group, p._max.updatedAt]));

    return new Map(
      reviews.map((review) => {
        const updatedAt = lastUpdate.get(review.postGroup);
        return [
          review.postGroup,
          {
            status: review.status,
            comment: review.comment,
            reviewerName: review.reviewerName,
            createdAt: review.createdAt,
            outdated: !!updatedAt && updatedAt > review.createdAt,
          },
        ];
      })
    );
  }

  // the badges of the calendar, for the posts of the visible range
  async getDecisions(orgId: string, query: ReviewDecisionsQueryDto) {
    // at most half a year at once, like a long list view page
    const start = dayjs(query.startDate);
    const limit = start.add(186, 'day');
    const end = dayjs(query.endDate).isAfter(limit) ? limit : dayjs(query.endDate);
    const groups = (
      await this._reviewLinksRepository.getCalendarGroups(
        orgId,
        start.toDate(),
        end.toDate()
      )
    ).map((p) => p.group);

    const decisions = await this.latestDecisions(orgId, groups);
    return Array.from(decisions.entries()).map(([group, decision]) => ({
      group,
      ...decision,
    }));
  }

  private async getActiveLink(token: string) {
    const link = await this._reviewLinksRepository.getLinkByToken(token);
    if (!link) {
      throw new NotFoundException('Review link not found');
    }

    return { link, status: linkStatus(link) };
  }

  // The page the client opens without an account: no ids but the post
  // groups (to send a decision), no tokens, only the posts of the link
  async getPublicReview(token: string) {
    const { link, status } = await this.getActiveLink(token);
    // a link that is off says only that and who to ask, not whose posts it
    // showed
    if (status !== 'active') {
      return {
        status,
        organizationName: link.organization.name,
        organizationLogo: link.organization.logo?.path || null,
        customerName: null as string | null,
        from: null as Date | null,
        to: null as Date | null,
        expiresAt: link.expiresAt,
        posts: [] as any[],
      };
    }

    const header = {
      status,
      organizationName: link.organization.name,
      organizationLogo: link.organization.logo?.path || null,
      customerName: link.customer?.name || null,
      from: link.from,
      to: link.to,
      expiresAt: link.expiresAt,
    };

    const posts = await this._reviewLinksRepository.getScopePosts(link);
    const groups = [...new Set(posts.map((p) => p.group))];
    const [threadPosts, decisions] = await Promise.all([
      groups.length
        ? this._reviewLinksRepository.getThreadPosts(
            link.organizationId,
            groups
          )
        : Promise.resolve([]),
      this.latestDecisions(link.organizationId, groups, link.id),
    ]);

    const childOf = new Map(threadPosts.map((p) => [p.parentPostId, p]));
    const thread = (id: string) => {
      const list = [];
      let next = childOf.get(id);
      while (next && list.length < 50) {
        list.push({ content: next.content, media: publicMedia(next.image) });
        next = childOf.get(next.id);
      }
      return list;
    };

    const byGroup = new Map<string, any>();
    for (const post of posts) {
      if (!byGroup.has(post.group)) {
        byGroup.set(post.group, {
          group: post.group,
          publishDate: post.publishDate,
          state: post.state,
          decision: decisions.get(post.group) || null,
          items: [],
        });
      }

      byGroup.get(post.group).items.push({
        channel: {
          name: post.integration.name,
          picture: post.integration.picture,
          identifier: post.integration.providerIdentifier,
          profile: post.integration.profile,
        },
        content: post.content,
        media: publicMedia(post.image),
        thread: thread(post.id),
      });
    }

    return { ...header, posts: Array.from(byGroup.values()) };
  }

  async addDecision(
    token: string,
    group: string,
    body: PostReviewDecisionDto,
    ip?: string
  ) {
    const { link, status } = await this.getActiveLink(token);
    if (status !== 'active') {
      throw new GoneException(
        status === 'revoked'
          ? 'This review link was revoked'
          : 'This review link has expired'
      );
    }

    if (!(await this._reviewLinksRepository.isGroupInScope(link, group))) {
      throw new NotFoundException('Post not found');
    }

    const review = await this._reviewLinksRepository.createReview({
      reviewLinkId: link.id,
      organizationId: link.organizationId,
      postGroup: group,
      status: body.status,
      comment: body.comment || null,
      reviewerName: body.reviewerName || null,
    });

    const who = body.reviewerName || 'A client';
    const client = link.customer?.name ? ` (${link.customer.name})` : '';
    this._activityLogService
      .record({
        organizationId: link.organizationId,
        category: 'post',
        action:
          body.status === 'APPROVED'
            ? 'Client approved post'
            : 'Client requested changes',
        summary:
          body.status === 'APPROVED'
            ? `${who} approved a post from a review link${client}`
            : `${who} requested changes on a post from a review link${client}: ${body.comment}`,
        entityType: 'post',
        entityId: group,
        ip,
        metadata: { reviewLinkId: link.id, status: body.status },
      })
      .catch(() => {});

    return {
      status: review.status,
      comment: review.comment,
      reviewerName: review.reviewerName,
      createdAt: review.createdAt,
      outdated: false,
    };
  }
}
