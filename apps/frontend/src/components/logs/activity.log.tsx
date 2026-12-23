'use client';

import React, { FC, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { useDebounce } from 'use-debounce';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { newDayjs } from '@gitroom/frontend/components/layout/set.timezone';
import {
  ACTIVITY_CATEGORIES,
  ActivityItem,
  LogsFetchError,
  logsQuery,
  useActivityLog,
  useDownloadLog,
} from '@gitroom/frontend/components/logs/logs.hooks';
import {
  Avatar,
  Chip,
  DetailGrid,
  DownloadIcon,
  EmptyState,
  ListSkeleton,
  LoadFailed,
  NoAccess,
  Pager,
  RelativeTime,
  SearchInput,
  Segmented,
  focusRing,
  ghostButton,
  inputClass,
  isTypingTarget,
} from '@gitroom/frontend/components/logs/logs.ui';

const PAGE_SIZE = 50;

type Range = 'today' | '7d' | '30d' | '90d' | 'custom';

const categoryDot: Record<string, string> = {
  auth: 'bg-newChart1',
  post: 'bg-newChart3',
  channel: 'bg-newChart2',
  team: 'bg-newChart5',
  settings: 'bg-newChart4',
  media: 'bg-newChart6',
  billing: 'bg-newChart4',
  api: 'bg-newChart1',
  other: 'bg-textItemBlur',
};

const categoryLabel = (value: string) =>
  value === 'api' ? 'API' : value[0].toUpperCase() + value.slice(1);

// the ISO bounds of a range, in the user's timezone
const rangeBounds = (range: Range, from: string, to: string) => {
  const today = newDayjs().startOf('day');
  switch (range) {
    case 'today':
      return { from: today.toISOString(), to: '' };
    case '7d':
      return { from: today.subtract(6, 'day').toISOString(), to: '' };
    case '30d':
      return { from: today.subtract(29, 'day').toISOString(), to: '' };
    case '90d':
      return { from: today.subtract(89, 'day').toISOString(), to: '' };
    default:
      return {
        from: from ? newDayjs(`${from}T00:00:00`).toISOString() : '',
        to: to ? newDayjs(`${to}T23:59:59`).toISOString() : '',
      };
  }
};

export const ActivityLog: FC = () => {
  const t = useT();
  const toaster = useToaster();
  const download = useDownloadLog();
  const searchRef = useRef<HTMLInputElement>(null);

  const [search, setSearch] = useState('');
  const [q] = useDebounce(search.trim(), 300);
  const [userId, setUserId] = useState('');
  const [category, setCategory] = useState('');
  const [range, setRange] = useState<Range>('30d');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const bounds = useMemo(
    () => rangeBounds(range, customFrom, customTo),
    [range, customFrom, customTo]
  );

  const filters = useMemo(
    () => ({ userId, category, q, from: bounds.from, to: bounds.to }),
    [userId, category, q, bounds]
  );

  // a new filter starts from the first page
  const filtersKey = JSON.stringify(filters);
  const [paging, setPaging] = useState({ key: filtersKey, page: 1 });
  const page = paging.key === filtersKey ? paging.page : 1;
  const setPage = useCallback(
    (value: number) => {
      setPaging({ key: filtersKey, page: value });
      window.scrollTo({ top: 0 });
    },
    [filtersKey]
  );

  const { data, error, isLoading, isValidating, mutate } = useActivityLog({
    ...filters,
    page,
    pageSize: PAGE_SIZE,
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && !isTypingTarget(e.target)) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const groups = useMemo(() => {
    const today = newDayjs().format('YYYY-MM-DD');
    const yesterday = newDayjs().subtract(1, 'day').format('YYYY-MM-DD');
    const list: { key: string; label: string; items: ActivityItem[] }[] = [];
    (data?.items || []).forEach((item) => {
      const date = newDayjs(item.createdAt);
      const key = date.format('YYYY-MM-DD');
      let group = list[list.length - 1];
      if (!group || group.key !== key) {
        group = {
          key,
          label:
            key === today
              ? t('today', 'Today')
              : key === yesterday
              ? t('yesterday', 'Yesterday')
              : date.format(
                  date.year() === newDayjs().year()
                    ? 'ddd, D MMM'
                    : 'ddd, D MMM YYYY'
                ),
          items: [],
        };
        list.push(group);
      }
      group.items.push(item);
    });
    return list;
  }, [data, t]);

  const hasFilters = !!(q || userId || category || range === 'custom');

  const clearFilters = useCallback(() => {
    setSearch('');
    setUserId('');
    setCategory('');
    setRange('30d');
    setCustomFrom('');
    setCustomTo('');
  }, []);

  const exportLog = useCallback(async () => {
    setDownloading(true);
    try {
      await download(
        `/logs/activity/export?${logsQuery(filters)}`,
        `activity-log-${newDayjs().format('YYYY-MM-DD')}.txt`
      );
    } catch (err) {
      toaster.show(
        t('logs_download_failed', 'Could not download the log'),
        'warning'
      );
    }
    setDownloading(false);
  }, [download, filters, toaster, t]);

  if ((error as LogsFetchError)?.status === 403) {
    return <NoAccess />;
  }

  const categories = [
    { value: '', label: t('all', 'All') },
    ...ACTIVITY_CATEGORIES.map((value) => ({
      value,
      label: t(`logs_category_${value}`, categoryLabel(value)),
    })),
  ];

  return (
    <div className="flex flex-col gap-[12px]">
      <div className="flex flex-wrap items-center gap-[8px]">
        <SearchInput
          ref={searchRef}
          value={search}
          onChange={setSearch}
          label={t('logs_search_activity', 'Search activity')}
          placeholder={t('logs_search_activity', 'Search activity')}
          className="flex-1 min-w-[220px] mobile:min-w-full"
        />
        <select
          aria-label={t('logs_filter_user', 'User')}
          value={userId}
          onChange={(e) => setUserId(e.target.value)}
          className={clsx(inputClass, '!border-btnBorder focus:!border-btnPrimary min-w-[160px] max-w-[240px] mobile:max-w-none mobile:flex-1')}
        >
          <option value="">{t('logs_all_users', 'All users')}</option>
          {(data?.users || []).map((user) => (
            <option key={user.id} value={user.id}>
              {user.name || user.email}
            </option>
          ))}
        </select>
        <Segmented<Range>
          label={t('logs_date_range', 'Date range')}
          value={range}
          onChange={setRange}
          size="sm"
          options={[
            { value: 'today', label: t('today', 'Today') },
            { value: '7d', label: t('logs_7d', '7d') },
            { value: '30d', label: t('logs_30d', '30d') },
            { value: '90d', label: t('logs_90d', '90d') },
            { value: 'custom', label: t('logs_custom', 'Custom') },
          ]}
        />
        <button
          type="button"
          className={clsx(ghostButton, 'ms-auto mobile:ms-0')}
          onClick={exportLog}
          disabled={downloading}
        >
          <DownloadIcon />
          {t('logs_download_txt', 'Download .txt')}
        </button>
      </div>

      {range === 'custom' && (
        <div className="flex flex-wrap items-center gap-[8px] text-[13px] text-textItemBlur">
          <label className="flex items-center gap-[8px]">
            {t('logs_from', 'From')}
            <input
              type="date"
              value={customFrom}
              max={customTo || undefined}
              onChange={(e) => setCustomFrom(e.target.value)}
              className={clsx(inputClass, 'h-[34px]')}
            />
          </label>
          <label className="flex items-center gap-[8px]">
            {t('logs_to', 'To')}
            <input
              type="date"
              value={customTo}
              min={customFrom || undefined}
              onChange={(e) => setCustomTo(e.target.value)}
              className={clsx(inputClass, 'h-[34px]')}
            />
          </label>
        </div>
      )}

      <div
        className="flex gap-[6px] overflow-x-auto pb-[2px] -mx-[2px] px-[2px]"
        role="group"
        aria-label={t('logs_category', 'Category')}
      >
        {categories.map((option) => (
          <Chip
            key={option.value || 'all'}
            active={category === option.value}
            onClick={() => setCategory(option.value)}
          >
            {!!option.value && (
              <span
                className={clsx(
                  'w-[6px] h-[6px] rounded-full',
                  categoryDot[option.value]
                )}
              />
            )}
            {option.label}
          </Chip>
        ))}
      </div>

      <div
        className={clsx(
          'border border-newBorder rounded-[12px] bg-newBgColorInner shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden transition-opacity',
          isValidating && !isLoading && 'opacity-70'
        )}
      >
        {isLoading && !data ? (
          <ListSkeleton />
        ) : error ? (
          <LoadFailed onRetry={() => mutate()} />
        ) : !data?.items.length ? (
          <EmptyState
            icon={
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <path
                  d="M12 8v4l2.5 2.5M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            }
            title={
              hasFilters
                ? t('logs_activity_no_match', 'Nothing matches these filters')
                : t('logs_activity_empty', 'No activity yet')
            }
            description={
              hasFilters
                ? t(
                    'logs_activity_no_match_description',
                    'Try another search, user, category or a longer date range.'
                  )
                : t(
                    'logs_activity_empty_description',
                    'When people sign in, schedule posts or change settings, it shows up here.'
                  )
            }
            action={
              hasFilters ? (
                <button type="button" className={ghostButton} onClick={clearFilters}>
                  {t('logs_clear_filters', 'Clear filters')}
                </button>
              ) : undefined
            }
          />
        ) : (
          <>
            {groups.map((group) => (
              <section key={group.key} aria-label={group.label}>
                <h3 className="px-[16px] py-[8px] bg-newTableHeader text-[12px] font-[600] uppercase tracking-[0.04em] text-textItemBlur border-b border-newTableBorder">
                  {group.label}
                </h3>
                <ul>
                  {group.items.map((item) => (
                    <ActivityRow
                      key={item.id}
                      item={item}
                      open={expanded === item.id}
                      onToggle={() =>
                        setExpanded((current) =>
                          current === item.id ? null : item.id
                        )
                      }
                    />
                  ))}
                </ul>
              </section>
            ))}
            <Pager
              page={page}
              pageSize={PAGE_SIZE}
              total={data.total}
              onChange={setPage}
            />
          </>
        )}
      </div>
    </div>
  );
};

const ActivityRow: FC<{
  item: ActivityItem;
  open: boolean;
  onToggle: () => void;
}> = ({ item, open, onToggle }) => {
  const t = useT();
  const category = item.category || 'other';
  return (
    <li className="border-b border-newTableBorder last:border-b-0">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className={clsx(
          'w-full flex items-center gap-[12px] px-[16px] py-[12px] text-start hover:bg-boxHover transition-colors',
          focusRing,
          '!ring-offset-0 focus-visible:!ring-inset',
          open && 'bg-boxHover'
        )}
      >
        <Avatar
          name={item.user?.name}
          email={item.user?.email}
          picture={item.user?.picture}
        />
        <div className="flex-1 min-w-0 flex flex-col gap-[2px]">
          <div className="text-[14px] text-newTextColor truncate mobile:whitespace-normal mobile:line-clamp-2">
            {item.summary || item.action}
          </div>
          <div className="flex items-center gap-[8px] text-[12px] text-textItemBlur min-w-0">
            <span className="truncate">
              {item.user?.name ||
                item.user?.email ||
                t('logs_system', 'System')}
            </span>
            <span className="inline-flex items-center gap-[5px] shrink-0 border border-newTableBorder rounded-full px-[8px] leading-[18px]">
              <span
                className={clsx(
                  'w-[6px] h-[6px] rounded-full',
                  categoryDot[category] || categoryDot.other
                )}
              />
              {t(`logs_category_${category}`, categoryLabel(category))}
            </span>
          </div>
        </div>
        <div className="text-[12px] text-textItemBlur shrink-0">
          <RelativeTime date={item.createdAt} />
        </div>
        <svg
          className={clsx(
            'shrink-0 text-textItemBlur transition-transform',
            open && 'rotate-180'
          )}
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="m6 9 6 6 6-6"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      {open && (
        <div className="px-[16px] pb-[14px] ps-[60px] mobile:ps-[16px] bg-boxHover">
          <DetailGrid
            items={[
              { label: t('logs_action', 'Action'), value: item.action },
              {
                label: t('logs_time', 'Time'),
                value: newDayjs(item.createdAt).format(
                  'ddd, D MMM YYYY HH:mm:ss'
                ),
              },
              { label: t('logs_email', 'Email'), value: item.user?.email },
              {
                label: t('logs_request', 'Request'),
                value:
                  item.method || item.path
                    ? `${item.method || ''} ${item.path || ''}`.trim()
                    : undefined,
                mono: true,
              },
              {
                label: t('logs_status', 'Status'),
                value: item.statusCode ? String(item.statusCode) : undefined,
                mono: true,
              },
              {
                label: t('logs_entity', 'Entity'),
                value:
                  item.entityType || item.entityId
                    ? [item.entityType, item.entityId].filter(Boolean).join(' · ')
                    : undefined,
                mono: true,
              },
              { label: t('logs_ip', 'IP'), value: item.ip, mono: true },
              { label: t('logs_user_agent', 'User agent'), value: item.userAgent },
            ]}
          />
        </div>
      )}
    </li>
  );
};
