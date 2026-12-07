import { BadRequestException, Injectable } from '@nestjs/common';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import { State } from '@prisma/client';
import { ReportsRepository } from '@gitroom/nestjs-libraries/database/prisma/reports/reports.repository';
import { ClientReportQueryDto } from '@gitroom/nestjs-libraries/dtos/reports/client.report.dto';
import { stripHtmlValidation } from '@gitroom/helpers/utils/strip.html.validation';

dayjs.extend(utc);
dayjs.extend(timezone);

// more posts than a report can print, the totals still count all of them
const MAX_POSTS = 2000;
const EXCERPT_LENGTH = 280;

type ReportStatus = 'published' | 'failed' | 'scheduled' | 'draft';

const STATUSES: Record<State, ReportStatus> = {
  PUBLISHED: 'published',
  ERROR: 'failed',
  QUEUE: 'scheduled',
  DRAFT: 'draft',
};

// plain text on one line, cut by characters, so an emoji or a styled letter
// is never cut in half
const excerpt = (content: string | null) => {
  const characters = Array.from(
    stripHtmlValidation('normal', content || '', true)
      .replace(/\s+/g, ' ')
      .trim()
  );
  return characters.length > EXCERPT_LENGTH
    ? characters.slice(0, EXCERPT_LENGTH - 1).join('').trimEnd() + '…'
    : characters.join('');
};

@Injectable()
export class ReportsService {
  constructor(private _reportsRepository: ReportsRepository) {}

  // The posts of a month on the channels of a client (or of every channel),
  // with the totals of each channel. The reach / engagement metrics are not
  // in it: they are loaded live from each platform (see Analytics).
  async getClientReport(
    org: { id: string; name: string },
    query: ClientReportQueryDto
  ) {
    const tz = query.timezone || 'UTC';
    // from the first day of the month to the first day of the next one, in
    // the timezone of the user
    const from = dayjs.tz(`${query.month}-01 00:00`, tz);
    const to = dayjs.tz(
      `${dayjs(`${query.month}-01`).add(1, 'month').format('YYYY-MM')}-01 00:00`,
      tz
    );

    const customer = query.customer
      ? await this._reportsRepository.getCustomer(org.id, query.customer)
      : null;
    if (query.customer && !customer) {
      throw new BadRequestException('Client not found');
    }

    const scope = {
      organizationId: org.id,
      customerId: customer?.id,
      from: from.toDate(),
      to: to.toDate(),
    };

    const [channels, posts, counts] = await Promise.all([
      this._reportsRepository.getChannels(org.id, customer?.id),
      this._reportsRepository.getPosts(scope, MAX_POSTS + 1),
      this._reportsRepository.countPosts(scope),
    ]);

    const totals = (integrationId: string) => {
      const list = counts.filter((p) => p.integrationId === integrationId);
      const count = (state: State) =>
        list.find((p) => p.state === state)?._count._all || 0;
      return {
        total: list.reduce((all, p) => all + p._count._all, 0),
        published: count('PUBLISHED'),
        failed: count('ERROR'),
        scheduled: count('QUEUE'),
        draft: count('DRAFT'),
      };
    };

    return {
      organization: org.name,
      customer,
      month: query.month,
      timezone: tz,
      from: scope.from,
      to: scope.to,
      truncated: posts.length > MAX_POSTS,
      // a disabled channel is listed only when it posted in the month
      channels: channels
        .map(({ customName, ...channel }) => ({
          ...channel,
          name: customName || channel.name,
          totals: totals(channel.id),
        }))
        .filter((channel) => !channel.disabled || channel.totals.total > 0),
      posts: posts.slice(0, MAX_POSTS).map((post) => ({
        id: post.id,
        group: post.group,
        integrationId: post.integrationId,
        publishDate: post.publishDate,
        status: STATUSES[post.state],
        releaseURL: post.releaseURL,
        excerpt: excerpt(post.content),
      })),
    };
  }
}
