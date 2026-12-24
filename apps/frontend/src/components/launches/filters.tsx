'use client';

import { useCalendar, ListStateFilter } from '@gitroom/frontend/components/launches/calendar.context';
import clsx from 'clsx';
import dayjs from 'dayjs';
import { FC, useCallback, useEffect, useState } from 'react';
import {
  clientColor,
  SelectCustomer,
} from '@gitroom/frontend/components/launches/select.customer';
import { SelectChannels } from '@gitroom/frontend/components/launches/select.channels';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { newDayjs } from '@gitroom/frontend/components/layout/set.timezone';
import { BottomSheet } from '@gitroom/frontend/components/ui/bottom.sheet.component';
import { FilterIcon } from '@gitroom/frontend/components/ui/icons';
import { useClickOutside } from '@mantine/hooks';
import { TimezoneLine } from '@gitroom/frontend/components/launches/helpers/date.picker';
import { useNewPost } from '@gitroom/frontend/components/launches/new.post';
import { useCalendarCommandListener } from '@gitroom/frontend/components/launches/helpers/use.calendar.command';
import { isModalOpen } from '@gitroom/frontend/components/layout/new-modal';
import { isTypingTarget } from '@gitroom/frontend/components/logs/logs.ui';
import { CalendarMenu } from '@gitroom/frontend/components/launches/calendar.menu';
import {
  isTouchScreen,
  useShortcutsHelp,
} from '@gitroom/frontend/components/layout/command.palette';

// Helper function to get start and end dates based on display type
function getDateRange(
  display: 'day' | 'week' | 'month' | 'list',
  referenceDate?: string
) {
  const date = referenceDate ? newDayjs(referenceDate) : newDayjs();

  switch (display) {
    case 'day':
      return {
        startDate: date.format('YYYY-MM-DD'),
        endDate: date.format('YYYY-MM-DD'),
      };
    case 'week':
      return {
        startDate: date.startOf('isoWeek').format('YYYY-MM-DD'),
        endDate: date.endOf('isoWeek').format('YYYY-MM-DD'),
      };
    case 'month':
      return {
        startDate: date.startOf('month').format('YYYY-MM-DD'),
        endDate: date.endOf('month').format('YYYY-MM-DD'),
      };
    case 'list':
      return {
        startDate: date.format('YYYY-MM-DD'),
        endDate: date.format('YYYY-MM-DD'),
      };
  }
}

interface StatusOption {
  value: ListStateFilter;
  label: string;
  // the colour of the state on the calendar posts
  dot?: string;
}

// the status choices of the filter panel (the list view has its own tabs)
const StatusOptions: FC<{
  value: ListStateFilter;
  options: StatusOption[];
  onChange: (value: ListStateFilter) => void;
}> = ({ value, options, onChange }) => (
  <div className="flex flex-wrap gap-[6px]">
    {options.map((option) => (
      <button
        key={option.value}
        type="button"
        aria-pressed={option.value === value}
        onClick={() => onChange(option.value)}
        className={clsx(
          'h-[32px] px-[12px] rounded-full border text-[13px] font-[500] flex items-center gap-[7px] transition-colors',
          option.value === value
            ? 'bg-boxFocused border-btnPrimary dark:border-newTableTextFocused text-textItemFocused'
            : 'border-btnBorder bg-btnSimple text-newTextColor hover:bg-btnHover'
        )}
      >
        {option.dot && (
          <span className={clsx('w-[8px] h-[8px] rounded-full', option.dot)} />
        )}
        {option.label}
      </button>
    ))}
  </div>
);

export const Filters = () => {
  const calendar = useCalendar();
  const t = useT();
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Calculate display date range text, short is the phone version
  const getDisplayText = (short?: boolean) => {
    const startDate = newDayjs(calendar.startDate);
    const endDate = newDayjs(calendar.endDate);

    switch (calendar.display) {
      case 'day':
        return startDate.format(short ? 'ddd, MMM D' : 'dddd, MMM D, YYYY');
      case 'week':
        // "Nov 30 – Dec 6, 2026", "Dec 7 – 13, 2026"
        if (!startDate.isSame(endDate, 'year')) {
          return `${startDate.format('MMM D, YYYY')} – ${endDate.format(
            'MMM D, YYYY'
          )}`;
        }
        return `${startDate.format('MMM D')} – ${endDate.format(
          startDate.isSame(endDate, 'month') ? 'D, YYYY' : 'MMM D, YYYY'
        )}`;
      case 'month':
        return startDate.format('MMMM YYYY');
      default:
        return '';
    }
  };

  const setToday = useCallback(() => {
    const today = newDayjs();
    const currentRange = getDateRange(
      calendar.display as 'day' | 'week' | 'month'
    );

    // Check if we're already showing today's range
    if (
      calendar.startDate === currentRange.startDate &&
      calendar.endDate === currentRange.endDate
    ) {
      return; // No need to set the same range
    }

    calendar.setFilters({
      startDate: currentRange.startDate,
      endDate: currentRange.endDate,
      display: calendar.display as 'day' | 'week' | 'month',
      customer: calendar.customer,
    });
  }, [calendar]);

  // Day, Week and Month open on today when it is in view, else on the period
  // that was in view
  const setView = useCallback(
    (display: 'day' | 'week' | 'month') => () => {
      if (calendar.display === display) {
        return;
      }
      const today = newDayjs().format('YYYY-MM-DD');
      const range = getDateRange(
        display,
        today >= calendar.startDate && today <= calendar.endDate
          ? today
          : calendar.startDate
      );
      calendar.setFilters({
        startDate: range.startDate,
        endDate: range.endDate,
        display,
        customer: calendar.customer,
      });
    },
    [calendar]
  );

  const setList = useCallback(() => {
    if (calendar.display === 'list') {
      return;
    }

    const range = getDateRange('list');
    calendar.setFilters({
      startDate: range.startDate,
      endDate: range.endDate,
      display: 'list',
      customer: calendar.customer,
    });
  }, [calendar]);

  const setCustomer = useCallback(
    (customer: string) => {
      if (calendar.customer === customer) {
        return; // No need to set the same customer
      }
      calendar.setFilters({
        startDate: calendar.startDate,
        endDate: calendar.endDate,
        display: calendar.display as 'day' | 'week' | 'month',
        customer: customer,
      });
    },
    [calendar]
  );

  const next = useCallback(() => {
    const currentStart = newDayjs(calendar.startDate);
    let nextStart: dayjs.Dayjs;

    switch (calendar.display) {
      case 'day':
        nextStart = currentStart.add(1, 'day');
        break;
      case 'week':
        nextStart = currentStart.add(1, 'week');
        break;
      case 'month':
        nextStart = currentStart.add(1, 'month');
        break;
      default:
        nextStart = currentStart.add(1, 'week');
    }

    const range = getDateRange(
      calendar.display as 'day' | 'week' | 'month',
      nextStart.format('YYYY-MM-DD')
    );
    calendar.setFilters({
      startDate: range.startDate,
      endDate: range.endDate,
      display: calendar.display as 'day' | 'week' | 'month',
      customer: calendar.customer,
    });
  }, [calendar]);

  const previous = useCallback(() => {
    const currentStart = newDayjs(calendar.startDate);
    let prevStart: dayjs.Dayjs;

    switch (calendar.display) {
      case 'day':
        prevStart = currentStart.subtract(1, 'day');
        break;
      case 'week':
        prevStart = currentStart.subtract(1, 'week');
        break;
      case 'month':
        prevStart = currentStart.subtract(1, 'month');
        break;
      default:
        prevStart = currentStart.subtract(1, 'week');
    }

    const range = getDateRange(
      calendar.display as 'day' | 'week' | 'month',
      prevStart.format('YYYY-MM-DD')
    );
    calendar.setFilters({
      startDate: range.startDate,
      endDate: range.endDate,
      display: calendar.display as 'day' | 'week' | 'month',
      customer: calendar.customer,
    });
  }, [calendar]);

  const isListView = calendar.display === 'list';

  const setListStateFilter = useCallback(
    (next: ListStateFilter) => () => {
      if (calendar.listState === next) return;
      calendar.setListState(next);
    },
    [calendar]
  );

  const listStateOptions: StatusOption[] = [
    { value: 'all', label: t('all', 'All') },
    {
      value: 'scheduled',
      label: t('scheduled', 'Scheduled'),
      dot: 'bg-btnPrimary',
    },
    { value: 'draft', label: t('drafts', 'Drafts'), dot: 'bg-textItemBlur' },
    {
      value: 'published',
      label: t('published', 'Published'),
      dot: 'bg-emerald-500',
    },
    { value: 'failed', label: t('failed', 'Failed'), dot: 'bg-red-500' },
  ];

  const previousPage = useCallback(() => {
    if (calendar.listPage > 0) {
      calendar.setListPage(calendar.listPage - 1);
    }
  }, [calendar]);

  const nextPage = useCallback(() => {
    if (calendar.listPage < calendar.listTotalPages - 1) {
      calendar.setListPage(calendar.listPage + 1);
    }
  }, [calendar]);

  const client = calendar.integrations.find(
    (p) => p.customer?.id && p.customer.id === calendar.customer
  )?.customer;
  // what narrows the calendar down now, each one click away from being removed
  const activeFilters = [
    ...(client
      ? [
          {
            key: 'client',
            label: client.name || '',
            color: clientColor(client.id),
            clear: () => setCustomer(''),
          },
        ]
      : []),
    ...(calendar.selectedChannels
      ? [
          {
            key: 'channels',
            label:
              calendar.selectedChannels.length === 1
                ? calendar.integrations.find(
                    (p) => p.id === calendar.selectedChannels?.[0]
                  )?.name || t('channel_one', '1 channel')
                : `${calendar.selectedChannels.length} ${t(
                    'channels_lower',
                    'channels'
                  )}`,
            color: undefined,
            clear: () => calendar.setSelectedChannels(null),
          },
        ]
      : []),
    ...(!isListView && calendar.listState !== 'all'
      ? [
          {
            key: 'status',
            label:
              listStateOptions.find((p) => p.value === calendar.listState)
                ?.label || '',
            color: undefined,
            clear: () => calendar.setListState('all'),
          },
        ]
      : []),
  ];
  const filterRef = useClickOutside(() => setFiltersOpen(false));
  useEffect(() => {
    if (!filtersOpen) return;
    const esc = (e: KeyboardEvent) =>
      e.key === 'Escape' && setFiltersOpen(false);
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [filtersOpen]);

  const createPost = useNewPost();
  const openShortcuts = useShortcutsHelp();

  // "Today (T)" tooltips, where there is a keyboard
  const [keyboard] = useState(() => !isTouchScreen());
  const shortcutHint = (label: string, key: string) =>
    keyboard
      ? { 'data-tooltip-id': 'tooltip', 'data-tooltip-content': `${label} (${key})` }
      : {};

  // the failed posts badge: they are in the list, the latest first
  const showFailed = useCallback(() => {
    setList();
    calendar.setListState('failed');
  }, [setList, calendar]);

  const goToday = isListView ? setView('week') : setToday;
  const goPrevious = isListView ? previousPage : previous;
  const goNext = isListView ? nextPage : next;

  // sent by the command palette
  useCalendarCommandListener('create-post', ({ integration }) =>
    createPost(integration)
  );
  useCalendarCommandListener('today', goToday);
  useCalendarCommandListener('customer', ({ customer }) =>
    setCustomer(customer)
  );
  useCalendarCommandListener('status', ({ state, list }) => {
    if (list) {
      setList();
    }
    calendar.setListState(state);
  });

  // keyboard shortcuts, quiet while typing or under a modal
  useEffect(() => {
    if (isTouchScreen()) {
      return;
    }
    const keys: Record<string, () => void> = {
      c: () => calendar.integrations.length && createPost(),
      t: goToday,
      ArrowLeft: goPrevious,
      k: goPrevious,
      ArrowRight: goNext,
      j: goNext,
      d: setView('day'),
      w: setView('week'),
      m: setView('month'),
      l: setList,
      '/': () =>
        document.querySelector<HTMLInputElement>('#channel-search')?.focus(),
      '?': openShortcuts,
    };
    const onKey = (e: KeyboardEvent) => {
      const action = keys[e.key];
      if (
        !action ||
        e.repeat ||
        e.defaultPrevented ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        isTypingTarget(e.target) ||
        isModalOpen() ||
        document.querySelector('[aria-modal="true"]') ||
        // the channel search is there only with many channels
        (e.key === '/' && !document.querySelector('#channel-search'))
      ) {
        return;
      }
      e.preventDefault();
      action();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    calendar.integrations,
    createPost,
    goToday,
    goPrevious,
    goNext,
    setView,
    setList,
    openShortcuts,
  ]);

  const filterFields = (
    <>
      {!isListView && (
        <div className="flex flex-col gap-[8px]">
          <div className="text-[14px] font-[600] text-textItemBlur">
            {t('post_status', 'Status')}
          </div>
          <StatusOptions
            value={calendar.listState}
            options={listStateOptions}
            onChange={calendar.setListState}
          />
        </div>
      )}
      <SelectCustomer
        allowAll={true}
        list={true}
        customer={calendar.customer as string}
        onChange={(customer: string) => setCustomer(customer)}
        integrations={calendar.integrations}
      />
      <SelectChannels />
    </>
  );

  // segmented control (Day / Week / Month, list states, calendar / list)
  const segment = (active: boolean) =>
    clsx(
      'h-[30px] px-[12px] rounded-[8px] text-[13px] font-[500] flex items-center justify-center whitespace-nowrap cursor-pointer transition-colors',
      active
        ? 'bg-newBgColorInner dark:bg-btnSimple text-newTextColor shadow-[0_1px_2px_rgba(16,24,40,0.10)]'
        : 'text-textItemBlur hover:text-newTextColor'
    );
  const segmentGroup =
    'flex flex-row items-center gap-[2px] p-[3px] rounded-[10px] bg-newBgLineColor dark:bg-newBgColor';
  const iconButton =
    'w-[32px] h-[32px] rounded-[8px] flex items-center justify-center text-textItemBlur rtl:rotate-180';

  return (
    <div className="text-newTextColor flex flex-row flex-wrap gap-[8px] items-center select-none">
      {/* phones: view switcher and filter first, then the date or list row */}
      {!isListView && (
        <div className="flex flex-[1_1_0%] min-w-[270px] flex-row items-center gap-[6px] mobile:min-w-0 mobile:order-3 mobile:basis-full">
          <button
            type="button"
            onClick={setToday}
            {...shortcutHint(t('today', 'Today'), 'T')}
            className="h-[36px] px-[12px] rounded-[10px] border border-btnBorder bg-btnSimple text-[13px] font-[600] text-newTextColor hover:bg-btnHover transition-colors me-[4px] mobile:me-0 mobile:ms-[4px] mobile:order-4"
          >
            {t('today', 'Today')}
          </button>
          <button
            type="button"
            onClick={previous}
            aria-label={t('previous', 'Previous')}
            {...shortcutHint(t('previous', 'Previous'), '←')}
            className={clsx(iconButton, 'hover:bg-boxHover hover:text-newTextColor mobile:order-1')}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
            >
              <path
                d="M15 18l-6-6 6-6"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <button
            type="button"
            onClick={next}
            aria-label={t('next', 'Next')}
            {...shortcutHint(t('next', 'Next'), '→')}
            className={clsx(iconButton, 'hover:bg-boxHover hover:text-newTextColor mobile:order-3')}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
            >
              <path
                d="M9 18l6-6-6-6"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <div className="ms-[6px] mobile:ms-0 shrink-0 whitespace-nowrap mobile:shrink mobile:min-w-0 font-heading text-[17px] tablet:text-[16px] mobile:text-[15px] font-[600] text-newTextColor mobile:truncate mobile:order-2 mobile:flex-1 mobile:text-center">
            <span className="mobile:hidden">{getDisplayText()}</span>
            <span className="hidden mobile:inline">{getDisplayText(true)}</span>
          </div>
          {calendar.failedCount > 0 && (
            <button
              type="button"
              onClick={showFailed}
              data-tooltip-id="tooltip"
              data-tooltip-content={t(
                'failed_posts_hint',
                'Posts that failed to publish in this period. Click to see every failed post'
              )}
              className="shrink-0 h-[26px] px-[9px] mobile:px-[7px] rounded-full border border-red-500/25 bg-red-500/10 text-red-600 dark:text-red-400 text-[12px] font-[600] flex items-center gap-[5px] tabular-nums hover:bg-red-500/15 transition-colors mobile:order-5"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.2" />
                <path d="M12 7.5v5M12 16.2h.01" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
              </svg>
              {calendar.failedCount}
              <span className="tablet:hidden">{t('failed_lower', 'failed')}</span>
            </button>
          )}
        </div>
      )}
      {isListView && (
        <div className="flex flex-grow flex-row items-center gap-[10px] mobile:flex-wrap mobile:order-3 mobile:basis-full mobile:min-w-0 mobile:gap-[8px]">
          <div
            className={clsx(
              segmentGroup,
              'mobile:order-1 mobile:w-full mobile:overflow-x-auto'
            )}
          >
            {listStateOptions.map((option) => (
              <button
                type="button"
                key={option.value}
                onClick={setListStateFilter(option.value)}
                className={clsx(
                  segment(calendar.listState === option.value),
                  'mobile:flex-1 mobile:px-[8px]'
                )}
              >
                {/* the list has no past posts under "all" */}
                {option.value === 'all'
                  ? t('upcoming', 'Upcoming')
                  : option.label}
              </button>
            ))}
          </div>
          <div
            className={clsx(
              'flex items-center gap-[2px] mobile:order-2 mobile:w-full',
              calendar.listTotalPages <= 1 && 'mobile:hidden'
            )}
          >
            <button
              type="button"
              onClick={previousPage}
              disabled={calendar.listPage <= 0}
              aria-label={t('previous', 'Previous')}
              className={clsx(
                iconButton,
                calendar.listPage > 0
                  ? 'hover:bg-boxHover hover:text-newTextColor'
                  : 'opacity-40 cursor-not-allowed'
              )}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
              >
                <path
                  d="M15 18l-6-6 6-6"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <div className="px-[6px] text-[13px] font-[500] text-textItemBlur tabular-nums whitespace-nowrap mobile:flex-1 mobile:text-center">
              {t('page', 'Page')} {calendar.listPage + 1} {t('of', 'of')}{' '}
              {Math.max(1, calendar.listTotalPages)}
            </div>
            <button
              type="button"
              onClick={nextPage}
              disabled={calendar.listPage >= calendar.listTotalPages - 1}
              aria-label={t('next', 'Next')}
              className={clsx(
                iconButton,
                calendar.listPage < calendar.listTotalPages - 1
                  ? 'hover:bg-boxHover hover:text-newTextColor'
                  : 'opacity-40 cursor-not-allowed'
              )}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
              >
                <path
                  d="M9 18l6-6-6-6"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </div>
          <div className="flex-1 mobile:hidden" />
        </div>
      )}
      {/* everything that narrows the calendar down is behind one button. A
          panel under it, a sheet on phones */}
      <div
        ref={filterRef}
        className={clsx('relative mobile:order-2', filtersOpen && 'z-[500]')}
      >
        <button
          type="button"
          onClick={() => setFiltersOpen(!filtersOpen)}
          aria-haspopup="dialog"
          aria-expanded={filtersOpen}
          className={clsx(
            'h-[36px] px-[12px] mobile:px-0 mobile:w-[36px] rounded-[10px] border flex items-center justify-center gap-[7px] text-[13px] font-[500] bg-btnSimple hover:bg-btnHover transition-colors',
            activeFilters.length
              ? 'border-btnPrimary text-textItemFocused'
              : 'border-btnBorder text-newTextColor'
          )}
        >
          <FilterIcon size={16} />
          <span className="mobile:hidden">{t('filter', 'Filter')}</span>
          {!!activeFilters.length && (
            <span className="min-w-[18px] h-[18px] px-[5px] rounded-full bg-btnPrimary text-white text-[11px] font-[600] flex items-center justify-center tabular-nums mobile:absolute mobile:-top-[5px] mobile:-end-[5px]">
              {activeFilters.length}
            </span>
          )}
        </button>
        {filtersOpen && (
          <div
            role="dialog"
            aria-label={t('filter', 'Filter')}
            className="mobile:hidden absolute end-0 top-[42px] w-[340px] max-h-[min(640px,calc(100vh-170px))] overflow-y-auto p-[16px] flex flex-col gap-[16px] rounded-[14px] bg-newBgColorInner border border-newBorder shadow-menu scrollbar scrollbar-thumb-newColColor scrollbar-track-transparent"
          >
            {filterFields}
          </div>
        )}
        {filtersOpen && (
          <div className="hidden mobile:contents">
            <BottomSheet
              title={t('filter', 'Filter')}
              onClose={() => setFiltersOpen(false)}
              button={{
                label: t('done', 'Done'),
                onClick: () => setFiltersOpen(false),
              }}
            >
              <div className="flex flex-col gap-[16px]">{filterFields}</div>
            </BottomSheet>
          </div>
        )}
      </div>
      <div
        className={clsx(
          segmentGroup,
          'mobile:order-1 mobile:flex-1 mobile:overflow-x-auto'
        )}
      >
        <div
          className={clsx(segment(calendar.display === 'day'), 'mobile:flex-1 mobile:px-[6px]')}
          onClick={setView('day')}
          {...shortcutHint(t('day', 'Day'), 'D')}
        >
          {t('day', 'Day')}
        </div>
        <div
          className={clsx(segment(calendar.display === 'week'), 'mobile:flex-1 mobile:px-[6px]')}
          onClick={setView('week')}
          {...shortcutHint(t('week', 'Week'), 'W')}
        >
          {t('week', 'Week')}
        </div>
        <div
          className={clsx(segment(calendar.display === 'month'), 'mobile:flex-1 mobile:px-[6px]')}
          onClick={setView('month')}
          {...shortcutHint(t('month', 'Month'), 'M')}
        >
          {t('month', 'Month')}
        </div>
        <div
          className={clsx(segment(isListView), 'mobile:flex-1 mobile:px-[6px]')}
          onClick={setList}
          {...shortcutHint(t('list', 'List'), 'L')}
        >
          {t('list', 'List')}
        </div>
      </div>
      <CalendarMenu />
      {!!activeFilters.length && (
        <div className="basis-full flex flex-wrap items-center gap-[6px] order-last">
          {activeFilters.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={p.clear}
              aria-label={`${t('remove_filter', 'Remove filter')}: ${p.label}`}
              className="h-[28px] ps-[10px] pe-[8px] rounded-full bg-boxFocused text-textItemFocused text-[12px] font-[600] flex items-center gap-[6px] hover:brightness-95"
            >
              {p.color && (
                <span
                  className="w-[8px] h-[8px] rounded-full"
                  style={{ backgroundColor: p.color }}
                />
              )}
              <span className="max-w-[180px] truncate">{p.label}</span>
              <svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </button>
          ))}
        </div>
      )}
      <TimezoneLine className="basis-full order-last" />
    </div>
  );
};
