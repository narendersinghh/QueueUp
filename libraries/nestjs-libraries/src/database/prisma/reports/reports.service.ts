import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import { Organization, State } from '@prisma/client';
import { ReportsRepository } from '@gitroom/nestjs-libraries/database/prisma/reports/reports.repository';
import {
  ChannelResultsQueryDto,
  ClientReportQueryDto,
} from '@gitroom/nestjs-libraries/dtos/reports/client.report.dto';
import { IntegrationService } from '@gitroom/nestjs-libraries/database/prisma/integrations/integration.service';
import { IntegrationManager } from '@gitroom/nestjs-libraries/integrations/integration.manager';
import {
  AnalyticsData,
  AnalyticsKind,
} from '@gitroom/nestjs-libraries/integrations/social/social.integrations.interface';
import { timer } from '@gitroom/helpers/utils/timer';
import { stripHtmlValidation } from '@gitroom/helpers/utils/strip.html.validation';

dayjs.extend(utc);
dayjs.extend(timezone);

// more posts than a report can print, the totals still count all of them
const MAX_POSTS = 2000;
const EXCERPT_LENGTH = 280;

// a platform that needs longer is left out of the report
const RESULTS_TIMEOUT = 30000;
// the longest period asked for at once, when the platform has no own limit
const MAX_WINDOW_DAYS = 90;
// the latest days come late on most platforms, and one can be missing
const LATE_DAYS = 3;

export interface ReportNumber {
  total: number;
  labels: string[]; // the metrics it is made of, as the platform names them
  perDay?: boolean; // the average of the days: people can't be added up
  now?: boolean; // not of the month: how many there are today
  // the days it covers, when that is not the whole month
  from?: string;
  to?: string;
}

export interface ChannelResults {
  status: 'ok' | 'none' | 'unsupported' | 'disconnected' | 'paid' | 'failed';
  reach?: ReportNumber;
  engagement?: ReportNumber;
  followers?: ReportNumber;
}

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
  constructor(
    private _reportsRepository: ReportsRepository,
    private _integrationService: IntegrationService,
    private _integrationManager: IntegrationManager
  ) {}

  // The posts of a month on the channels of a client (or of every channel),
  // with the totals of each channel. The reach, engagement and followers are
  // asked for each channel on its own (getChannelResults).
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

    const [channels, posts, counts, logo] = await Promise.all([
      this._reportsRepository.getChannels(org.id, customer?.id),
      this._reportsRepository.getPosts(scope, MAX_POSTS + 1),
      this._reportsRepository.countPosts(scope),
      this._reportsRepository.getLogo(org.id),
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
      logo: logo?.logo?.path || null,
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

  // Reach, engagement and followers of a channel in a month
  async getChannelResults(
    org: Organization,
    integrationId: string,
    query: ChannelResultsQueryDto
  ): Promise<ChannelResults> {
    const channel = await this._integrationService.getIntegrationById(
      org.id,
      integrationId
    );
    if (!channel || channel.deletedAt) {
      throw new NotFoundException('Channel not found');
    }

    const provider = this._integrationManager.getSocialIntegration(
      channel.providerIdentifier
    );
    if (!provider?.analytics || !provider.analyticsDays?.().length) {
      return { status: 'unsupported' };
    }
    if (channel.refreshNeeded) {
      return { status: 'disconnected' };
    }
    if (provider.paidAnalytics && query.paid !== 'true') {
      return { status: 'paid' };
    }

    try {
      return await Promise.race([
        this.loadResults(
          org,
          channel.id,
          query.month,
          provider.analyticsPeriodTotals
        ),
        timer(RESULTS_TIMEOUT).then(
          (): ChannelResults => ({ status: 'failed' })
        ),
      ]);
    } catch (err) {
      return { status: 'failed' };
    }
  }

  private async loadResults(
    org: Organization,
    channelId: string,
    month: string,
    periodTotals?: number
  ): Promise<ChannelResults> {
    const today = dayjs().startOf('day');
    const first = dayjs(`${month}-01`).startOf('day');
    const end = first.endOf('month').startOf('day');
    const last = end.isAfter(today) ? today : end;
    // nothing is measured before the first day is over
    if (!last.isAfter(first)) {
      return { status: 'none' };
    }

    const loaded: AnalyticsData[] = [];
    let from = first;
    // a window that only holds today has nothing measured yet, asked for it
    // the platform gives yesterday a second time
    while (!from.isAfter(last) && from.isBefore(today)) {
      const longest = from.add(
        (periodTotals || MAX_WINDOW_DAYS) - 1,
        'day'
      );
      const to = longest.isAfter(last) ? last : longest;
      const back = today.diff(to, 'day');
      const days = to.diff(from, 'day') + 1;

      const { analytics, problem } =
        await this._integrationService.loadAnalytics(
          org,
          channelId,
          String(
            // totals of the window are of exactly these days. Daily values
            // are asked with a day more and cut to the month below
            !periodTotals ? days + 1 : back ? days : Math.max(1, days - 1)
          ),
          false,
          Math.max(0, back - 1)
        );
      if (problem) {
        return { status: problem.reconnect ? 'disconnected' : 'failed' };
      }
      loaded.push(...analytics.filter((metric) => metric.kind));
      from = to.add(1, 'day');
    }

    const range = {
      first: first.format('YYYY-MM-DD'),
      last: last.format('YYYY-MM-DD'),
    };
    const number = (...kinds: AnalyticsKind[]) =>
      this.reportNumber(
        loaded.filter((metric) => kinds.includes(metric.kind!)),
        range,
        !!periodTotals
      );

    const reach = number('reach') || number('views');
    const engagement = number('engagement');
    const followers =
      number('newFollowers', 'lostFollowers') || number('followers');

    return {
      status: reach || engagement || followers ? 'ok' : 'none',
      ...(reach ? { reach } : {}),
      ...(engagement ? { engagement } : {}),
      ...(followers ? { followers } : {}),
    };
  }

  // The metrics of one kind as one number of the month: what was measured on
  // other days is left out, and missing days are told
  private reportNumber(
    metrics: AnalyticsData[],
    { first, last }: { first: string; last: string },
    periodTotals: boolean
  ): ReportNumber | undefined {
    const values: { value: number; date?: string }[] = [];
    const labels = new Set<string>();
    const seen = new Set<string>();
    const perDay = metrics.some((p) => p.aggregation === 'average');
    const now = metrics.some((p) => p.aggregation === 'latest');

    for (const metric of metrics) {
      const sign = metric.kind === 'lostFollowers' ? -1 : 1;
      // one value of the whole window, not a day
      const whole =
        now ||
        (periodTotals &&
          !perDay &&
          (metric.notDaily || metric.data?.length === 1));
      if (whole) {
        const value = Number(metric.total);
        if (metric.total !== undefined && Number.isFinite(value)) {
          values.push({ value: sign * value });
          labels.add(metric.label);
        }
        continue;
      }

      for (const { total, date } of metric.data || []) {
        const key = `${metric.label}:${date}`;
        if (
          date < first ||
          date > last ||
          seen.has(key) ||
          !Number.isFinite(Number(total))
        ) {
          continue;
        }
        seen.add(key);
        labels.add(metric.label);
        values.push({ value: sign * Number(total), date });
      }
    }

    if (!values.length) {
      return undefined;
    }

    const sum = values.reduce((all, p) => all + p.value, 0);
    const dates = values
      .map((p) => p.date!)
      .filter((date) => !!date)
      .sort();
    const from = dates[0];
    const to = dates[dates.length - 1];
    const partial =
      dates.length > 0 &&
      (dayjs(from).diff(first, 'day') > 1 ||
        dayjs(last).diff(to, 'day') > LATE_DAYS);

    return {
      total: Math.round(perDay ? sum / values.length : sum),
      labels: [...labels],
      ...(perDay ? { perDay } : {}),
      ...(now ? { now } : {}),
      ...(partial ? { from, to } : {}),
    };
  }
}
