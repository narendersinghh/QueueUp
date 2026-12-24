'use client';

import React, { FC, useCallback, useMemo, useState } from 'react';
import useSWR from 'swr';
import { capitalize, uniqBy } from 'lodash';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { Button } from '@gitroom/react/form/button';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import { useCalendar } from '@gitroom/frontend/components/launches/calendar.context';
import {
  fromUtc,
  getTimezone,
  newDayjs,
} from '@gitroom/frontend/components/layout/set.timezone';
import { downloadCsv } from '@gitroom/frontend/components/launches/import.csv.modal';

export type ReportStatus = 'published' | 'failed' | 'scheduled' | 'draft';

export interface ReportChannel {
  id: string;
  name: string;
  picture: string | null;
  providerIdentifier: string;
  profile: string | null;
  disabled: boolean;
  customer: { id: string; name: string } | null;
  totals: {
    total: number;
    published: number;
    failed: number;
    scheduled: number;
    draft: number;
  };
}

export interface ReportPost {
  id: string;
  group: string;
  integrationId: string;
  publishDate: string;
  status: ReportStatus;
  releaseURL: string | null;
  excerpt: string;
}

export interface ReportNumber {
  total: number;
  labels: string[];
  perDay?: boolean;
  now?: boolean;
  from?: string;
  to?: string;
}

export interface ChannelResults {
  status: 'ok' | 'none' | 'unsupported' | 'disconnected' | 'paid' | 'failed';
  reach?: ReportNumber;
  engagement?: ReportNumber;
  followers?: ReportNumber;
}

// by the id of the channel, one that is not in it is still loading
export type ReportResults = Record<string, ChannelResults>;

export interface ClientReport {
  organization: string;
  logo: string | null;
  customer: { id: string; name: string } | null;
  month: string;
  timezone: string;
  truncated: boolean;
  channels: ReportChannel[];
  posts: ReportPost[];
}

const MONTHS_BACK = 24;

export const platformName = (identifier: string) =>
  capitalize(identifier.replace(/[-_]/g, ' '));

// only web addresses are links, anything else stays text
export const isWebUrl = (url?: string | null): url is string =>
  !!url && /^https?:\/\//i.test(url);

// the report is only read, never imported back: text a spreadsheet would run
// as a formula is kept as text
const textCell = (value: string) =>
  /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;

// the month is read in the timezone the dates are shown in
const reportPath = (month: string, customer?: string) =>
  `/reports/client?${new URLSearchParams({
    month,
    timezone: getTimezone(),
    ...(customer ? { customer } : {}),
  }).toString()}`;

export const useClientReport = (month: string, customer?: string) => {
  const fetch = useFetch();
  const load = useCallback(async (path: string): Promise<ClientReport> => {
    const response = await fetch(path);
    if (!response.ok) {
      throw new Error('Could not load the report');
    }
    return response.json();
  }, []);
  return useSWR(month ? reportPath(month, customer) : null, load, {
    revalidateOnFocus: false,
  });
};

type Fetch = ReturnType<typeof useFetch>;

export const loadChannelResults = async (
  fetch: Fetch,
  channelId: string,
  month: string,
  paid = false
): Promise<ChannelResults> => {
  try {
    const response = await fetch(
      `/reports/client/results/${channelId}?${new URLSearchParams({
        month,
        ...(paid ? { paid: 'true' } : {}),
      }).toString()}`
    );
    return response.ok ? await response.json() : { status: 'failed' };
  } catch (err) {
    return { status: 'failed' };
  }
};

// the platforms answer in seconds: a few channels at a time
const CHANNELS_AT_ONCE = 4;

export const loadReportResults = async (
  fetch: Fetch,
  report: ClientReport,
  onChange?: (results: ReportResults) => void
) => {
  const waiting = [...report.channels];
  let results: ReportResults = {};
  await Promise.all(
    Array.from({ length: CHANNELS_AT_ONCE }, async () => {
      for (let next = waiting.shift(); next; next = waiting.shift()) {
        const loaded = await loadChannelResults(fetch, next.id, report.month);
        results = { ...results, [next.id]: loaded };
        onChange?.(results);
      }
    })
  );
  return results;
};

type Translate = ReturnType<typeof useT>;

const shortDay = (day: string) => newDayjs(`${day}T00:00:00`).format('MMM D');

// What a number of the results is: the metrics it is made of, and the days
// when it is not the whole month
export const resultMeaning = (
  t: Translate,
  number: ReportNumber,
  withLabels = true
) =>
  [
    withLabels ? number.labels.join(' + ') : '',
    number.perDay ? t('analytics_average_per_day', 'Average per day') : '',
    number.from && number.to
      ? t('client_report_only_days', 'only {{from}} to {{to}}', {
          from: shortDay(number.from),
          to: shortDay(number.to),
        })
      : '',
  ]
    .filter(Boolean)
    .join(' · ');

export const followersMeaning = (t: Translate, number: ReportNumber) =>
  [
    number.now
      ? t('client_report_followers_today', 'In total, today')
      : t('client_report_followers_new', 'New in this month'),
    resultMeaning(t, number, false),
  ]
    .filter(Boolean)
    .join(' · ');

export const resultsNote = (
  t: Translate,
  status: ChannelResults['status'],
  platform: string
) =>
  ({
    ok: '',
    none: t(
      'client_report_results_none',
      'The platform has no numbers for this month.'
    ),
    unsupported: t(
      'client_report_results_unsupported',
      'There are no numbers for this platform.'
    ),
    disconnected: t(
      'client_report_results_disconnected',
      'This channel is disconnected, so its numbers could not be loaded.'
    ),
    paid: t(
      'analytics_paid_note',
      '{{platform}} charges for reading these numbers.',
      { platform, interpolation: { escapeValue: false } }
    ),
    failed: t(
      'client_report_results_failed',
      'The numbers could not be loaded.'
    ),
  }[status]);

export const reportFileName = (report: ClientReport, extension: string) =>
  [
    'queueup-report',
    report.customer?.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, ''),
    report.month,
  ]
    .filter((p) => p)
    .join('-') + `.${extension}`;

export const downloadReportCsv = (
  report: ClientReport,
  results: ReportResults,
  t: Translate
) => {
  const channels = new Map(report.channels.map((p) => [p.id, p]));
  downloadCsv(reportFileName(report, 'csv'), [
    [
      'date',
      'time',
      'client',
      'channel',
      'platform',
      'status',
      'text',
      'post_url',
    ],
    ...report.posts.map((post) => {
      const date = fromUtc(post.publishDate);
      const channel = channels.get(post.integrationId);
      return [
        date.format('YYYY-MM-DD'),
        date.format('HH:mm'),
        textCell(channel?.customer?.name || ''),
        textCell(channel?.name || ''),
        channel ? platformName(channel.providerIdentifier) : '',
        post.status,
        textCell(post.excerpt),
        isWebUrl(post.releaseURL) ? post.releaseURL : '',
      ];
    }),
    // the results of each channel, a second table under the posts
    [],
    [
      'channel',
      'platform',
      'client',
      'reach',
      'reach_note',
      'engagement',
      'engagement_note',
      'followers',
      'followers_note',
      'note',
    ],
    ...report.channels.map((channel) => {
      const platform = platformName(channel.providerIdentifier);
      const { status, reach, engagement, followers }: ChannelResults = results[
        channel.id
      ] || { status: 'failed' };
      return [
        textCell(channel.name),
        platform,
        textCell(channel.customer?.name || ''),
        reach ? String(reach.total) : '',
        reach ? resultMeaning(t, reach) : '',
        engagement ? String(engagement.total) : '',
        engagement ? resultMeaning(t, engagement) : '',
        followers ? String(followers.total) : '',
        followers ? followersMeaning(t, followers) : '',
        // the cost is not for the client who gets the file
        status === 'paid'
          ? t(
              'client_report_results_not_loaded',
              'The numbers were not loaded.'
            )
          : resultsNote(t, status, platform),
      ];
    }),
  ]);
};

const fieldClassName =
  'h-[40px] w-full rounded-[10px] border border-btnBorder bg-newBgColorInner px-[12px] text-[14px] text-newTextColor outline-none focus:border-btnPrimary focus:ring-[3px] focus:ring-boxFocused';

const ALL_CLIENTS = '';

export const ClientReportModal: FC<{
  customers: { id: string; name: string }[];
  customerId?: string;
}> = ({ customers, customerId: defaultCustomer }) => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const [customerId, setCustomerId] = useState(
    customers.some((p) => p.id === defaultCustomer)
      ? (defaultCustomer as string)
      : ALL_CLIENTS
  );
  // the last full month
  const months = useMemo(() => {
    const now = newDayjs().startOf('month');
    return Array.from({ length: MONTHS_BACK }, (_, index) =>
      now.subtract(index, 'month')
    );
  }, []);
  const [month, setMonth] = useState(months[1].format('YYYY-MM'));
  const [downloading, setDownloading] = useState(false);

  const download = useCallback(async () => {
    setDownloading(true);
    try {
      const response = await fetch(reportPath(month, customerId));
      if (!response.ok) {
        toaster.show(
          t('client_report_failed', 'Could not create the report'),
          'warning'
        );
        return;
      }
      const report: ClientReport = await response.json();
      if (!report.posts.length && !report.channels.length) {
        toaster.show(
          t('client_report_no_posts', 'There are no posts in this month'),
          'warning'
        );
        return;
      }
      downloadReportCsv(report, await loadReportResults(fetch, report), t);
    } catch (err) {
      toaster.show(
        t('client_report_failed', 'Could not create the report'),
        'warning'
      );
    } finally {
      setDownloading(false);
    }
  }, [month, customerId]);

  const openPrintable = useCallback(() => {
    window.open(
      `/reports/client?${new URLSearchParams({
        month,
        ...(customerId ? { customer: customerId } : {}),
      }).toString()}`,
      '_blank',
      'noopener'
    );
  }, [month, customerId]);

  return (
    <div className="flex flex-col gap-[24px] text-newTextColor">
      <div className="text-[13px] text-textItemBlur">
        {t(
          'client_report_about',
          'A summary of a month for your client: every post with its date, channel, status and link, and the reach, engagement and followers of each channel. Download it as a CSV file or open a page to print or save as PDF.'
        )}
      </div>

      <section className="flex flex-col gap-[14px]">
        <div className="grid grid-cols-2 mobile:grid-cols-1 gap-[12px]">
          <div className="flex flex-col gap-[6px]">
            <label
              htmlFor="client-report-customer"
              className="text-[13px] font-[600]"
            >
              {t('review_link_client', 'Client')}
            </label>
            <select
              id="client-report-customer"
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className={`${fieldClassName} !border-btnBorder focus:!border-btnPrimary`}
            >
              <option value={ALL_CLIENTS}>
                {customers.length
                  ? t(
                      'review_link_all_clients',
                      'All channels of every client'
                    )
                  : t('review_link_all_channels', 'All channels')}
              </option>
              {customers.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-[6px]">
            <label
              htmlFor="client-report-month"
              className="text-[13px] font-[600]"
            >
              {t('month', 'Month')}
            </label>
            <select
              id="client-report-month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className={`${fieldClassName} !border-btnBorder focus:!border-btnPrimary`}
            >
              {months.map((date) => (
                <option key={date.format('YYYY-MM')} value={date.format('YYYY-MM')}>
                  {date.format('MMMM YYYY')}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="text-[12px] text-textItemBlur">
          {t(
            'client_report_results_note',
            'Reach, engagement and followers come from each platform when the report is made. With many channels this can take a minute.'
          )}
        </div>
        <div className="flex gap-[8px] mobile:flex-col">
          <Button
            secondary
            onClick={download}
            loading={downloading}
            className="flex-1 mobile:flex-none"
          >
            {t('client_report_download_csv', 'Download CSV')}
          </Button>
          <Button onClick={openPrintable} className="flex-1 mobile:flex-none">
            {t('client_report_open', 'Open printable report')}
          </Button>
        </div>
      </section>
    </div>
  );
};

export const ReportIcon: FC<{ size?: number }> = ({ size = 18 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M14 3.5H7.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V8L14 3.5Z"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <path
      d="M14 3.5V8h4.5M9 17v-3M12 17v-5M15 17v-2"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

// opens the report of the calendar, with the client of the calendar filter
// selected
export const useClientReportModal = (
  // outside of the calendar the page passes its own channels
  channels?: { customer?: { id: string; name: string } | null }[]
) => {
  const modals = useModals();
  const t = useT();
  const calendar = useCalendar();
  const customers = useMemo(
    () =>
      uniqBy(
        (channels || calendar.integrations)
          .map((p) => p.customer)
          .filter(
            (c): c is { id: string; name: string } => !!c?.id && !!c?.name
          ),
        (c) => c.id
      ).sort((a, b) => a.name.localeCompare(b.name)),
    [channels, calendar.integrations]
  );
  return useCallback(
    (customerId?: string) => {
      modals.openModal({
        title: t('client_report', 'Client report'),
        withCloseButton: true,
        size: 560,
        children: (
          <ClientReportModal
            customers={customers}
            customerId={customerId ?? calendar.customer ?? ''}
          />
        ),
      });
    },
    [modals, customers, calendar.customer]
  );
};
