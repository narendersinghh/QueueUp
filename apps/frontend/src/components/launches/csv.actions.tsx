'use client';

import { useCallback, useState } from 'react';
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

// Import and export of the calendar menu
export const useCsvActions = () => {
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

  return { openImport, exportCsv, exporting: exporting || loading };
};
