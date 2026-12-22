'use client';

import { FC, ReactNode, useEffect, useState } from 'react';
import clsx from 'clsx';
import { useClickOutside } from '@mantine/hooks';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useCalendar } from '@gitroom/frontend/components/launches/calendar.context';
import { useCalendarCommandListener } from '@gitroom/frontend/components/launches/helpers/use.calendar.command';
import { useCsvActions } from '@gitroom/frontend/components/launches/csv.actions';
import {
  ReportIcon,
  useClientReportModal,
} from '@gitroom/frontend/components/reports/client.report.modal';
import {
  ShareIcon,
  useShareForReview,
} from '@gitroom/frontend/components/review-links/review.links.modal';

const CsvIcon: FC<{ out?: boolean }> = ({ out }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d={
        out
          ? 'M12 15V4m0 0L8 8m4-4 4 4M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3'
          : 'M12 4v11m0 0-4-4m4 4 4-4M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3'
      }
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

// The less used actions of the calendar, each with a line on what it does
export const CalendarMenu: FC = () => {
  const t = useT();
  const { integrations } = useCalendar();
  const [open, setOpen] = useState(false);
  const share = useShareForReview();
  const report = useClientReportModal();
  const { openImport, exportCsv, exporting } = useCsvActions();
  const ref = useClickOutside(() => setOpen(false));

  // also sent by Home and the command palette
  useCalendarCommandListener('report', () => report());
  useCalendarCommandListener('share-for-review', () => share());

  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [open]);

  if (!integrations.length) {
    return null;
  }

  const items: {
    label: string;
    hint: string;
    icon: ReactNode;
    disabled?: boolean;
    run: () => void;
  }[] = [
    {
      label: t('share_for_review', 'Share for review'),
      hint: t('share_for_review_hint', 'A link for a client to approve posts'),
      icon: <ShareIcon size={16} />,
      run: () => share(),
    },
    {
      label: t('client_report', 'Client report'),
      hint: t(
        'client_report_tooltip',
        'Monthly report of a client, as CSV or PDF'
      ),
      icon: <ReportIcon size={16} />,
      run: () => report(),
    },
    {
      label: t('import_csv', 'Import CSV'),
      hint: t('import_csv_tooltip', 'Schedule many posts from a CSV file'),
      icon: <CsvIcon />,
      run: openImport,
    },
    {
      label: exporting
        ? t('exporting', 'Exporting...')
        : t('export_csv', 'Export CSV'),
      hint: t(
        'export_csv_tooltip',
        'Download the posts of this view as a CSV file'
      ),
      icon: <CsvIcon out={true} />,
      disabled: exporting,
      run: exportCsv,
    },
  ];

  return (
    <div
      ref={ref}
      className={clsx('relative mobile:order-2', open && 'z-[500]')}
    >
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-label={t('more_actions', 'More actions')}
        aria-haspopup="menu"
        aria-expanded={open}
        className={clsx(
          'w-[36px] h-[36px] rounded-[10px] border flex items-center justify-center bg-newBgColorInner hover:bg-boxHover transition-colors',
          open
            ? 'border-btnPrimary text-textItemFocused'
            : 'border-newBorder text-textItemBlur'
        )}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="5" cy="12" r="1.9" />
          <circle cx="12" cy="12" r="1.9" />
          <circle cx="19" cy="12" r="1.9" />
        </svg>
      </button>
      {open && (
        <div
          role="menu"
          className="absolute end-0 top-[42px] w-[300px] p-[6px] flex flex-col rounded-[14px] bg-newBgColorInner border border-newBorder shadow-menu"
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              onClick={() => {
                setOpen(false);
                item.run();
              }}
              className="flex items-start gap-[12px] p-[10px] rounded-[10px] text-start hover:bg-boxHover disabled:opacity-50 disabled:pointer-events-none transition-colors"
            >
              <span className="mt-[2px] text-textItemBlur">{item.icon}</span>
              <span className="flex flex-col gap-[2px] min-w-0">
                <span className="text-[14px] leading-[18px] font-[600] text-newTextColor">
                  {item.label}
                </span>
                <span className="text-[12px] leading-[16px] text-textItemBlur">
                  {item.hint}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
