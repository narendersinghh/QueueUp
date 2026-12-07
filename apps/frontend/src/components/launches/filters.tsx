'use client';

import { useCalendar, ListStateFilter } from '@gitroom/frontend/components/launches/calendar.context';
import clsx from 'clsx';
import dayjs from 'dayjs';
import { useCallback, useState } from 'react';
import { SelectCustomer } from '@gitroom/frontend/components/launches/select.customer';
import { SelectChannels } from '@gitroom/frontend/components/launches/select.channels';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { newDayjs } from '@gitroom/frontend/components/layout/set.timezone';
import { BottomSheet } from '@gitroom/frontend/components/ui/bottom.sheet.component';
import { FilterIcon } from '@gitroom/frontend/components/ui/icons';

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

  const setDay = useCallback(() => {
    // If already in day view and showing today, don't change
    if (calendar.display === 'day') {
      const todayRange = getDateRange('day');
      if (calendar.startDate === todayRange.startDate) {
        return;
      }
    }

    const range = getDateRange('day');
    calendar.setFilters({
      startDate: range.startDate,
      endDate: range.endDate,
      display: 'day',
      customer: calendar.customer,
    });
  }, [calendar]);

  const setWeek = useCallback(() => {
    // If already in week view and showing current week, don't change
    if (calendar.display === 'week') {
      const currentWeekRange = getDateRange('week');
      if (calendar.startDate === currentWeekRange.startDate) {
        return;
      }
    }

    const range = getDateRange('week');
    calendar.setFilters({
      startDate: range.startDate,
      endDate: range.endDate,
      display: 'week',
      customer: calendar.customer,
    });
  }, [calendar]);

  const setMonth = useCallback(() => {
    // If already in month view and showing current month, don't change
    if (calendar.display === 'month') {
      const currentMonthRange = getDateRange('month');
      if (calendar.startDate === currentMonthRange.startDate) {
        return;
      }
    }

    const range = getDateRange('month');
    calendar.setFilters({
      startDate: range.startDate,
      endDate: range.endDate,
      display: 'month',
      customer: calendar.customer,
    });
  }, [calendar]);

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

  const setCalendarView = useCallback(() => {
    if (calendar.display !== 'list') {
      return;
    }

    const range = getDateRange('week');
    calendar.setFilters({
      startDate: range.startDate,
      endDate: range.endDate,
      display: 'week',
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

  const setCurrent = useCallback(
    (type: 'day' | 'week' | 'month') => () => {
      if (type === 'day') {
        setDay();
      } else if (type === 'week') {
        setWeek();
      } else if (type === 'month') {
        setMonth();
      }
    },
    [setDay, setWeek, setMonth]
  );

  const isListView = calendar.display === 'list';

  const setListStateFilter = useCallback(
    (next: ListStateFilter) => () => {
      if (calendar.listState === next) return;
      calendar.setListState(next);
    },
    [calendar]
  );

  const listStateOptions: { value: ListStateFilter; label: string }[] = [
    { value: 'all', label: t('all', 'All') },
    { value: 'scheduled', label: t('scheduled', 'Scheduled') },
    { value: 'draft', label: t('draft', 'Draft') },
    { value: 'published', label: t('published', 'Published') },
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
            className="h-[36px] px-[12px] rounded-[10px] border border-newBorder bg-btnSimple text-[13px] font-[600] text-newTextColor hover:bg-boxHover transition-colors me-[4px] mobile:me-0 mobile:ms-[4px] mobile:order-4"
          >
            {t('today', 'Today')}
          </button>
          <button
            type="button"
            onClick={previous}
            aria-label={t('previous', 'Previous')}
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
          <div className="ms-[6px] mobile:ms-0 min-w-0 font-heading text-[17px] tablet:text-[16px] mobile:text-[15px] font-[600] tracking-[-0.01em] text-newTextColor truncate mobile:order-2 mobile:flex-1 mobile:text-center">
            <span className="mobile:hidden">{getDisplayText()}</span>
            <span className="hidden mobile:inline">{getDisplayText(true)}</span>
          </div>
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
              <div
                key={option.value}
                onClick={setListStateFilter(option.value)}
                className={clsx(
                  segment(calendar.listState === option.value),
                  'mobile:flex-1 mobile:px-[8px]'
                )}
              >
                {option.label}
              </div>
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
      {/* phones get a single filter button that opens the filters sheet */}
      <div className="contents mobile:hidden">
        <SelectCustomer
          allowAll={true}
          customer={calendar.customer as string}
          onChange={(customer: string) => setCustomer(customer)}
          integrations={calendar.integrations}
        />
        <SelectChannels />
      </div>
      {calendar.integrations.length > 1 && (
        <button
          type="button"
          onClick={() => setFiltersOpen(true)}
          aria-label={t('select_channels', 'Select Channels')}
          className={clsx(
            'hidden mobile:flex mobile:order-2 relative w-[36px] h-[36px] rounded-[10px] border justify-center items-center bg-newBgColorInner',
            calendar.selectedChannels
              ? 'border-btnPrimary text-textItemFocused'
              : 'border-newBorder text-textItemBlur'
          )}
        >
          <FilterIcon />
          {calendar.selectedChannels && (
            <div className="absolute top-[6px] end-[6px] w-[6px] h-[6px] rounded-full bg-btnPrimary" />
          )}
        </button>
      )}
      <div
        className={clsx(
          segmentGroup,
          'mobile:order-1 mobile:flex-1 mobile:overflow-x-auto',
          isListView && 'hidden mobile:flex'
        )}
      >
        <div
          className={clsx(segment(calendar.display === 'day'), 'mobile:flex-1 mobile:px-[6px]')}
          onClick={setDay}
        >
          {t('day', 'Day')}
        </div>
        <div
          className={clsx(segment(calendar.display === 'week'), 'mobile:flex-1 mobile:px-[6px]')}
          onClick={setWeek}
        >
          {t('week', 'Week')}
        </div>
        <div
          className={clsx(segment(calendar.display === 'month'), 'mobile:flex-1 mobile:px-[6px]')}
          onClick={setMonth}
        >
          {t('month', 'Month')}
        </div>
        {/* the list toggle joins the view switcher on phones */}
        <div
          className={clsx(
            segment(isListView),
            'hidden mobile:flex mobile:flex-1 mobile:px-[6px]'
          )}
          onClick={setList}
        >
          {t('list', 'List')}
        </div>
      </div>
      <div className={clsx(segmentGroup, 'mobile:hidden')}>
        <div
          onClick={setCalendarView}
          data-tooltip-id="tooltip"
          data-tooltip-content={t('calendar', 'Calendar')}
          className={clsx(segment(!isListView), '!px-0 w-[32px]')}
        >
          {/*calendar*/}
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
          >
            <rect
              x="3.5"
              y="5"
              width="17"
              height="15.5"
              rx="3"
              stroke="currentColor"
              strokeWidth="1.7"
            />
            <path
              d="M3.5 10h17M8 3v4M16 3v4"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
            />
          </svg>
        </div>
        <div
          onClick={setList}
          data-tooltip-id="tooltip"
          data-tooltip-content={t('list', 'List')}
          className={clsx(segment(isListView), '!px-0 w-[32px]')}
        >
          {/*list*/}
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
          >
            <path
              d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>
      {filtersOpen && (
        <BottomSheet
          title={t('select_channels', 'Select Channels')}
          onClose={() => setFiltersOpen(false)}
          button={{
            label: t('done', 'Done'),
            onClick: () => setFiltersOpen(false),
          }}
        >
          <SelectCustomer
            allowAll={true}
            list={true}
            customer={calendar.customer as string}
            onChange={(customer: string) => setCustomer(customer)}
            integrations={calendar.integrations}
          />
          <SelectChannels list={true} />
        </BottomSheet>
      )}
    </div>
  );
};
