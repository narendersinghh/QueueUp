'use client';

import React, { FC, useMemo } from 'react';
import clsx from 'clsx';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import ImageWithFallback from '@gitroom/react/helpers/image.with.fallback';
import { LoadFailed } from '@gitroom/frontend/components/logs/logs.ui';
import { LoadingComponent } from '@gitroom/frontend/components/layout/loading';
import { LogoMark } from '@gitroom/frontend/components/new-layout/logo';
import { isUSCitizen } from '@gitroom/frontend/components/launches/helpers/isuscitizen.utils';
import {
  fromUtc,
  newDayjs,
} from '@gitroom/frontend/components/layout/set.timezone';
import {
  ClientReport,
  downloadReportCsv,
  isWebUrl,
  platformName,
  ReportChannel,
  ReportStatus,
  useClientReport,
} from '@gitroom/frontend/components/reports/client.report.modal';

// paper size and margins, the colours of the badges are printed as they are
const printStyle = `
  @page { size: A4; margin: 14mm 12mm; }
  @media print {
    body[class] { background: #ffffff !important; }
    .client-report { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .client-report thead { display: table-header-group; }
    .client-report tr, .client-report .avoid-break { break-inside: avoid; }
  }
`;

const STATUS_DOT: Record<ReportStatus, string> = {
  published: 'bg-emerald-500',
  failed: 'bg-red-500',
  scheduled: 'bg-btnPrimary',
  draft: 'bg-textItemBlur',
};

const cell = 'px-[10px] py-[8px] text-start align-top';
const headCell =
  'px-[10px] py-[8px] text-start text-[11px] font-[600] uppercase tracking-[0.04em] text-textItemBlur';
const numberCell = 'px-[10px] py-[8px] text-end tabular-nums align-top';

const ChannelName: FC<{ channel?: ReportChannel }> = ({ channel }) => {
  if (!channel) {
    return null;
  }
  return (
    <div className="flex items-center gap-[8px] min-w-0">
      <ImageWithFallback
        fallbackSrc="/no-picture.jpg"
        src={channel.picture || '/no-picture.jpg'}
        alt=""
        width={20}
        height={20}
        className="rounded-full shrink-0"
      />
      <div className="min-w-0 flex flex-col">
        <span className="font-[600] truncate">{channel.name}</span>
        <span className="text-[11px] text-textItemBlur truncate">
          {platformName(channel.providerIdentifier)}
        </span>
      </div>
    </div>
  );
};

const ReportSheet: FC<{ report: ClientReport }> = ({ report }) => {
  const t = useT();
  const channels = useMemo(
    () => new Map(report.channels.map((p) => [p.id, p])),
    [report.channels]
  );
  const showClient = !report.customer && report.channels.some((p) => p.customer);
  const totals = report.channels.reduce(
    (all, channel) => ({
      total: all.total + channel.totals.total,
      published: all.published + channel.totals.published,
      failed: all.failed + channel.totals.failed,
      scheduled: all.scheduled + channel.totals.scheduled,
      draft: all.draft + channel.totals.draft,
    }),
    { total: 0, published: 0, failed: 0, scheduled: 0, draft: 0 }
  );

  const statusLabel: Record<ReportStatus, string> = {
    published: t('published', 'Published'),
    failed: t('failed', 'Failed'),
    scheduled: t('scheduled', 'Scheduled'),
    draft: t('draft', 'Draft'),
  };

  const summary = [
    { label: statusLabel.published, value: totals.published, dot: STATUS_DOT.published },
    { label: statusLabel.failed, value: totals.failed, dot: STATUS_DOT.failed },
    { label: statusLabel.scheduled, value: totals.scheduled, dot: STATUS_DOT.scheduled },
    { label: t('drafts', 'Drafts'), value: totals.draft, dot: STATUS_DOT.draft },
  ];

  return (
    <article className="client-report w-full max-w-[1000px] mx-auto bg-newBgColorInner border border-newBorder rounded-[16px] p-[40px] mobile:p-[20px] flex flex-col gap-[32px] text-[13px] print:max-w-none print:border-0 print:rounded-none print:p-0">
      <header className="flex items-start justify-between gap-[24px] pb-[24px] border-b border-newBorder mobile:flex-col">
        <div className="flex items-center gap-[10px]" aria-label="QueueUp">
          <LogoMark size={36} />
          <span className="font-heading text-[22px] font-[700] leading-none">
            Queue<span className="text-brand-blue">Up</span>
          </span>
        </div>
        <div className="flex flex-col items-end gap-[4px] text-end mobile:items-start mobile:text-start">
          <div className="text-[12px] font-[600] uppercase tracking-[0.06em] text-textItemBlur">
            {t('client_report', 'Client report')}
          </div>
          <h1 className="font-heading text-[24px] font-[700] leading-tight">
            {report.customer?.name ||
              t('review_link_all_channels', 'All channels')}
          </h1>
          <div className="text-[15px] font-[500]">
            {newDayjs(`${report.month}-01T00:00:00`).format('MMMM YYYY')}
          </div>
          <div className="text-[12px] text-textItemBlur">
            {t('client_report_prepared_by', 'Prepared by {{name}}', {
              name: report.organization,
              interpolation: { escapeValue: false },
            })}{' '}
            · {newDayjs().format('MMM D, YYYY')} · {report.timezone}
          </div>
        </div>
      </header>

      <section className="grid grid-cols-4 mobile:grid-cols-2 gap-[12px] avoid-break">
        {summary.map((item) => (
          <div
            key={item.label}
            className="rounded-[12px] border border-newBorder px-[16px] py-[14px] flex flex-col gap-[6px]"
          >
            <div className="flex items-center gap-[8px] text-[12px] font-[500] text-textItemBlur">
              <span className={clsx('w-[8px] h-[8px] rounded-full', item.dot)} />
              {item.label}
            </div>
            <div className="font-heading text-[26px] font-[700] tabular-nums leading-none">
              {item.value}
            </div>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-[10px]">
        <h2 className="font-heading text-[16px] font-[600]">
          {t('client_report_channels', 'Channels')}
        </h2>
        {!report.channels.length ? (
          <div className="text-textItemBlur border border-dashed border-newBorder rounded-[10px] px-[14px] py-[16px] text-center">
            {t('client_report_no_channels', 'No channels')}
          </div>
        ) : (
          <div className="border border-newBorder rounded-[12px] overflow-x-auto print:overflow-visible">
            <table className="w-full border-collapse">
              <thead className="bg-newBgColor">
                <tr>
                  <th className={headCell}>{t('channel', 'Channel')}</th>
                  {showClient && (
                    <th className={headCell}>{t('review_link_client', 'Client')}</th>
                  )}
                  <th className={clsx(headCell, '!text-end')}>{statusLabel.published}</th>
                  <th className={clsx(headCell, '!text-end')}>{statusLabel.failed}</th>
                  <th className={clsx(headCell, '!text-end')}>{statusLabel.scheduled}</th>
                  <th className={clsx(headCell, '!text-end')}>{t('drafts', 'Drafts')}</th>
                  <th className={clsx(headCell, '!text-end')}>{t('total', 'Total')}</th>
                </tr>
              </thead>
              <tbody>
                {report.channels.map((channel) => (
                  <tr key={channel.id} className="border-t border-newBorder">
                    <td className={cell}>
                      <ChannelName channel={channel} />
                    </td>
                    {showClient && (
                      <td className={clsx(cell, 'text-textItemBlur')}>
                        {channel.customer?.name || '–'}
                      </td>
                    )}
                    <td className={numberCell}>{channel.totals.published}</td>
                    <td
                      className={clsx(
                        numberCell,
                        channel.totals.failed > 0 && 'text-red-600 font-[600]'
                      )}
                    >
                      {channel.totals.failed}
                    </td>
                    <td className={numberCell}>{channel.totals.scheduled}</td>
                    <td className={numberCell}>{channel.totals.draft}</td>
                    <td className={clsx(numberCell, 'font-[600]')}>
                      {channel.totals.total}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="text-[12px] text-textItemBlur">
          {t(
            'client_report_metrics',
            'Metrics: reach, impressions and engagement are loaded live from each platform and are not part of this report. See Analytics in QueueUp.'
          )}
        </div>
      </section>

      <section className="flex flex-col gap-[10px]">
        <h2 className="font-heading text-[16px] font-[600]">
          {t('client_report_posts', 'Posts')}{' '}
          <span className="text-textItemBlur font-[500] tabular-nums">
            ({totals.total})
          </span>
        </h2>
        {report.truncated && (
          <div className="text-[12px] text-textItemBlur">
            {t(
              'client_report_truncated',
              'Only the first {{count}} posts are listed, the totals count every post.',
              { count: report.posts.length }
            )}
          </div>
        )}
        {!report.posts.length ? (
          <div className="text-textItemBlur border border-dashed border-newBorder rounded-[10px] px-[14px] py-[16px] text-center">
            {t('client_report_no_posts', 'There are no posts in this month')}
          </div>
        ) : (
          <div className="border border-newBorder rounded-[12px] overflow-x-auto print:overflow-visible">
            <table className="w-full border-collapse">
              <thead className="bg-newBgColor">
                <tr>
                  <th className={clsx(headCell, 'w-[110px]')}>{t('date', 'Date')}</th>
                  <th className={clsx(headCell, 'w-[170px]')}>{t('channel', 'Channel')}</th>
                  <th className={clsx(headCell, 'w-[100px]')}>{t('post_status', 'Status')}</th>
                  <th className={headCell}>{t('client_report_text', 'Text')}</th>
                </tr>
              </thead>
              <tbody>
                {report.posts.map((post) => {
                  const date = fromUtc(post.publishDate);
                  return (
                    <tr key={post.id} className="border-t border-newBorder">
                      <td className={clsx(cell, 'whitespace-nowrap tabular-nums')}>
                        <div className="font-[600]">
                          {date.format(isUSCitizen() ? 'MMM D, YYYY' : 'D MMM YYYY')}
                        </div>
                        <div className="text-[11px] text-textItemBlur">
                          {date.format(isUSCitizen() ? 'h:mm A' : 'HH:mm')}
                        </div>
                      </td>
                      <td className={clsx(cell, 'max-w-[170px]')}>
                        <ChannelName channel={channels.get(post.integrationId)} />
                      </td>
                      <td className={cell}>
                        <span className="inline-flex items-center gap-[6px] whitespace-nowrap font-[500]">
                          <span
                            className={clsx(
                              'w-[8px] h-[8px] rounded-full',
                              STATUS_DOT[post.status]
                            )}
                          />
                          {statusLabel[post.status]}
                        </span>
                      </td>
                      <td className={cell}>
                        <div className="whitespace-pre-wrap break-words">
                          {post.excerpt ||
                            <span className="text-textItemBlur">–</span>}
                        </div>
                        {isWebUrl(post.releaseURL) && (
                          <a
                            href={post.releaseURL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-[4px] block text-[11px] text-btnPrimary break-all hover:underline"
                          >
                            {post.releaseURL}
                          </a>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </article>
  );
};

export const ClientReportPage: FC<{ month: string; customer?: string }> = ({
  month,
  customer,
}) => {
  const t = useT();
  const validMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : '';
  const { data, error, isLoading, mutate } = useClientReport(validMonth, customer);

  return (
    // a paper document: always the light colours, on screen and printed
    <div className="light min-h-screen w-full bg-newBgColor text-newTextColor print:bg-white">
      <style>{printStyle}</style>
      <div className="sticky top-0 z-[10] bg-newBgColor border-b border-newBorder print:hidden">
        <div className="max-w-[1000px] mx-auto px-[16px] h-[60px] flex items-center gap-[8px]">
          <div className="flex-1 text-[13px] text-textItemBlur truncate">
            {t(
              'client_report_print_hint',
              'Print the report or choose "Save as PDF" as the printer.'
            )}
          </div>
          <button
            type="button"
            disabled={!data}
            onClick={() => data && downloadReportCsv(data)}
            className="h-[36px] px-[12px] rounded-[10px] border border-newBorder bg-newBgColorInner hover:bg-boxHover text-[13px] font-[500] transition-colors disabled:opacity-50 disabled:pointer-events-none"
          >
            {t('client_report_download_csv', 'Download CSV')}
          </button>
          <button
            type="button"
            disabled={!data}
            onClick={() => window.print()}
            className="h-[36px] px-[14px] rounded-[10px] bg-btnPrimary text-white text-[13px] font-[600] hover:opacity-90 transition-opacity disabled:opacity-50 disabled:pointer-events-none"
          >
            {t('client_report_print', 'Print / Save as PDF')}
          </button>
        </div>
      </div>
      <main className="px-[16px] py-[32px] print:p-0">
        {validMonth && error && !data ? (
          <LoadFailed
            title={t('client_report_failed', 'Could not create the report')}
            onRetry={() => mutate()}
          />
        ) : !validMonth ? (
          <div className="max-w-[560px] mx-auto text-center text-textItemBlur border border-dashed border-newBorder rounded-[12px] px-[16px] py-[24px]">
            {t('client_report_failed', 'Could not create the report')}
          </div>
        ) : isLoading || !data ? (
          <LoadingComponent />
        ) : (
          <ReportSheet report={data} />
        )}
      </main>
    </div>
  );
};
