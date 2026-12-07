'use client';

import { FC, useCallback, useState } from 'react';
import clsx from 'clsx';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import { useCalendar } from '@gitroom/frontend/components/launches/calendar.context';
import { fromUtc } from '@gitroom/frontend/components/layout/set.timezone';
import { stripHtmlValidation } from '@gitroom/helpers/utils/strip.html.validation';
import {
  CSV_COLUMNS,
  downloadCsv,
  ImportCsvModal,
} from '@gitroom/frontend/components/launches/import.csv.modal';

// the import reads "schedule" and "draft", published and failed rows are
// skipped by it with an error
const STATES: Record<string, string> = {
  QUEUE: 'schedule',
  PUBLISHED: 'published',
  ERROR: 'failed',
  DRAFT: 'draft',
};

// the media of the posts isn't in the calendar list, it is read per group
const GROUPS_AT_ONCE = 5;

export const CsvActions: FC<{ iconOnly?: boolean }> = ({ iconOnly }) => {
  const fetch = useFetch();
  const t = useT();
  const toaster = useToaster();
  const modal = useModals();
  const {
    posts,
    listPosts,
    display,
    startDate,
    endDate,
    customer,
    integrations,
    reloadCalendarView,
    loading,
  } = useCalendar();
  const [exporting, setExporting] = useState(false);

  const openImport = useCallback(() => {
    modal.openModal({
      title: t('import_posts_csv', 'Import posts from CSV'),
      closeOnClickOutside: false,
      size: '960px',
      children: (close) => (
        <ImportCsvModal close={close} reload={reloadCalendarView} />
      ),
    });
  }, [reloadCalendarView, t]);

  const exportCsv = useCallback(async () => {
    const list = display === 'list' ? listPosts : posts;
    if (!list.length) {
      toaster.show(
        t('export_no_posts', 'There are no posts in this view to export'),
        'warning'
      );
      return;
    }
    setExporting(true);
    try {
      const groups = Array.from(new Set(list.map((post) => post.group)));
      const media = new Map<string, string[]>();
      for (let i = 0; i < groups.length; i += GROUPS_AT_ONCE) {
        await Promise.all(
          groups.slice(i, i + GROUPS_AT_ONCE).map(async (group) => {
            try {
              const data = await (await fetch(`/posts/group/${group}`)).json();
              for (const item of [data, ...(data?.siblings || [])]) {
                const first = item?.posts?.[0];
                if (first?.integration?.id) {
                  media.set(
                    `${group}:${first.integration.id}`,
                    (first.image || [])
                      .map((p: any) => p?.url || p?.path)
                      .filter((p: string) => p)
                  );
                }
              }
            } catch (err) {
              // the row is exported without its media
            }
          })
        );
      }

      const channelOf = (id: string) => integrations.find((p) => p.id === id);
      const rows = [...list]
        .sort(
          (a, b) =>
            fromUtc(a.publishDate).valueOf() - fromUtc(b.publishDate).valueOf()
        )
        .map((post) => {
          const date = fromUtc(post.publishDate);
          const channel = channelOf(post.integration?.id);
          const identifier =
            channel?.identifier || post.integration?.providerIdentifier || '';
          const name = channel?.name || post.integration?.name || '';
          // same columns as the import, so an export can be imported again
          return [
            date.format('YYYY-MM-DD'),
            date.format('HH:mm'),
            identifier ? `${identifier}:${name}` : name,
            '',
            stripHtmlValidation('none', post.content || '', false, true, false),
            (media.get(`${post.group}:${post.integration?.id}`) || []).join(
              '|'
            ),
            '',
            STATES[post.state] || (post.state || '').toLowerCase(),
            channel?.customer?.name || '',
            post.releaseURL || '',
            post.error || '',
          ];
        });

      const client = customer
        ? integrations.find((p) => p.customer?.id === customer)?.customer?.name
        : '';
      downloadCsv(
        [
          'queueup-posts',
          client?.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          display === 'list' ? 'list' : `${startDate}_${endDate}`,
        ]
          .filter((p) => p)
          .join('-') + '.csv',
        [
[...CSV_COLUMNS, 'client_name', 'post_url', 'error'],
          ...rows,
        ]
      );
    } finally {
      setExporting(false);
    }
  }, [
    display,
    listPosts,
    posts,
    integrations,
    customer,
    startDate,
    endDate,
    t,
  ]);

  const button = iconOnly
    ? 'w-[40px] h-[40px] shrink-0 rounded-[10px] border border-newBorder bg-btnSimple text-btnText flex items-center justify-center hover:bg-boxHover transition-colors'
    : 'flex-1 min-w-0 h-[32px] px-[8px] rounded-[8px] border border-newBorder bg-btnSimple text-btnText text-[13px] font-[500] flex items-center justify-center gap-[6px] hover:bg-boxHover transition-colors group-[.sidebar]:px-0';

  return (
    <div
      className={clsx(
        'flex gap-[6px]',
        !iconOnly && 'flex-1 group-[.sidebar]:flex-col'
      )}
    >
      <button
        type="button"
        onClick={openImport}
        className={button}
        aria-label={t('import_csv', 'Import CSV')}
        data-tooltip-id="tooltip"
        data-tooltip-content={t(
          'import_csv_tooltip',
          'Schedule many posts from a CSV file'
        )}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          <path
            d="M12 4v11m0 0-4-4m4 4 4-4M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {!iconOnly && (
          <span className="truncate group-[.sidebar]:hidden">
            {t('import_csv', 'Import CSV')}
          </span>
        )}
      </button>
      <button
        type="button"
        onClick={exportCsv}
        disabled={exporting || loading}
        className={clsx(
          button,
          'disabled:opacity-50 disabled:pointer-events-none'
        )}
        aria-label={t('export_csv', 'Export CSV')}
        data-tooltip-id="tooltip"
        data-tooltip-content={t(
          'export_csv_tooltip',
          'Download the posts of this view as a CSV file'
        )}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          <path
            d="M12 15V4m0 0L8 8m4-4 4 4M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {!iconOnly && (
          <span className="truncate group-[.sidebar]:hidden">
            {exporting
              ? t('exporting', 'Exporting...')
              : t('export_csv', 'Export CSV')}
          </span>
        )}
      </button>
    </div>
  );
};
