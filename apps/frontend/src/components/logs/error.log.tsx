'use client';

import React, {
  FC,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import clsx from 'clsx';
import copy from 'copy-to-clipboard';
import { capitalize } from 'lodash';
import { useSWRConfig } from 'swr';
import { useDebounce } from 'use-debounce';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { deleteDialog } from '@gitroom/react/helpers/delete.dialog';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { newDayjs } from '@gitroom/frontend/components/layout/set.timezone';
import { PlatformIcon } from '@gitroom/frontend/components/ui/platform.icon.component';
import { isWebUrl } from '@gitroom/frontend/components/reports/client.report.modal';
import {
  ERROR_SOURCES,
  ErrorBulkAction,
  ErrorFilters,
  ErrorItem,
  ErrorResponse,
  ErrorStatus,
  LogsFetchError,
  logsQuery,
  useDownloadLog,
  useErrorLog,
} from '@gitroom/frontend/components/logs/logs.hooks';
import {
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
  primaryButton,
} from '@gitroom/frontend/components/logs/logs.ui';

const PAGE_SIZE = 50;

const sourceDot: Record<string, string> = {
  frontend: 'bg-newChart1',
  backend: 'bg-newChart2',
  worker: 'bg-newChart3',
  integration: 'bg-newChart5',
  database: 'bg-newChart4',
};

// The client and the channel of a failed post, older rows do not have them
const errorChannel = ({ extra }: ErrorItem) =>
  [extra?.clientName, extra?.channelName]
    .filter((p) => typeof p === 'string' && p)
    .join(' · ');

// The same "Key: value" blocks as the .txt export
const errorAsText = (item: ErrorItem) => {
  const lines = [
    `Message: ${item.message}`,
    `Level: ${item.level}`,
    `Source: ${item.source}${item.platform ? ` (${item.platform})` : ''}`,
    errorChannel(item) && `Channel: ${errorChannel(item)}`,
    `Status: ${item.resolved ? 'resolved' : 'open'}`,
    `Count: ${item.count}`,
    `First seen: ${item.firstSeen}`,
    `Last seen: ${item.lastSeen}`,
    item.url && `URL: ${item.url}`,
    (item.method || item.statusCode) &&
      `Request: ${[item.method, item.statusCode].filter(Boolean).join(' ')}`,
    item.user && `User: ${item.user.name || ''} <${item.user.email}>`,
    item.organization &&
      `Organization: ${item.organization.name} (${item.organization.id})`,
    `Fingerprint: ${item.fingerprint}`,
    `ID: ${item.id}`,
    item.stack &&
      `Stack:\n${item.stack
        .split('\n')
        .map((line) => `  ${line}`)
        .join('\n')}`,
    item.extra &&
      Object.keys(item.extra).length > 0 &&
      `Extra:\n${JSON.stringify(item.extra, null, 2)
        .split('\n')
        .map((line) => `  ${line}`)
        .join('\n')}`,
  ];
  return lines.filter(Boolean).join('\n');
};

// What the list looks like once the action went through, shown right away
const applyLocally = (
  data: ErrorResponse,
  ids: string[],
  action: ErrorBulkAction,
  status: ErrorStatus
): ErrorResponse => {
  const set = new Set(ids);
  const affected = data.items.filter((item) => set.has(item.id));
  const wasOpen = affected.filter((item) => !item.resolved).length;
  const wasResolved = affected.length - wasOpen;
  const leaves =
    action === 'delete' ||
    (action === 'resolve' && status === 'open') ||
    (action === 'reopen' && status === 'resolved');
  const now = new Date().toISOString();
  const bySource = { ...data.counts.bySource };
  if (action === 'delete') {
    affected.forEach((item) => {
      bySource[item.source] = Math.max(0, (bySource[item.source] || 0) - 1);
    });
  }
  return {
    ...data,
    total: leaves ? Math.max(0, data.total - affected.length) : data.total,
    items: leaves
      ? data.items.filter((item) => !set.has(item.id))
      : data.items.map((item) =>
          set.has(item.id)
            ? {
                ...item,
                resolved: action === 'resolve',
                resolvedAt: action === 'resolve' ? now : undefined,
              }
            : item
        ),
    counts: {
      bySource,
      open:
        action === 'resolve'
          ? data.counts.open - wasOpen
          : action === 'reopen'
          ? data.counts.open + wasResolved
          : data.counts.open - wasOpen,
      resolved:
        action === 'resolve'
          ? data.counts.resolved + wasOpen
          : action === 'reopen'
          ? data.counts.resolved - wasResolved
          : data.counts.resolved - wasResolved,
    },
  };
};

export const ErrorLog: FC = () => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const user = useUser();
  const download = useDownloadLog();
  const { mutate: globalMutate } = useSWRConfig();
  const searchRef = useRef<HTMLInputElement>(null);
  const isInstanceAdmin = !!user?.isSuperAdmin;

  const [status, setStatus] = useState<ErrorStatus>('open');
  const [source, setSource] = useState('');
  const [level, setLevel] = useState('');
  const [search, setSearch] = useState('');
  const [q] = useDebounce(search.trim(), 300);
  const [scope, setScope] = useState<'org' | 'all'>('org');
  const [selected, setSelected] = useState<string[]>([]);
  const [allMatching, setAllMatching] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const filters = useMemo(
    () => ({ status, source, level, q, scope }),
    [status, source, level, q, scope]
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

  const query: ErrorFilters = { ...filters, page, pageSize: PAGE_SIZE };
  const { data, error, isLoading, isValidating, mutate } = useErrorLog(query);

  const clearSelection = useCallback(() => {
    setSelected([]);
    setAllMatching(false);
  }, []);

  // the selection is of the rows on screen
  useEffect(() => {
    clearSelection();
  }, [filtersKey, page]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && !isTypingTarget(e.target)) {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if (e.key === 'Escape') {
        clearSelection();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [clearSelection]);

  const items = data?.items || [];
  const allOnPage =
    items.length > 0 && items.every((item) => selected.includes(item.id));
  const someOnPage = !allOnPage && selected.length > 0;
  const selectedCount = allMatching ? data?.total || 0 : selected.length;

  const toggleOne = useCallback((id: string) => {
    setAllMatching(false);
    setSelected((current) =>
      current.includes(id)
        ? current.filter((p) => p !== id)
        : [...current, id]
    );
  }, []);

  const togglePage = useCallback(() => {
    setAllMatching(false);
    setSelected(allOnPage ? [] : items.map((item) => item.id));
  }, [allOnPage, items]);

  // every list (other pages, statuses) holds the rows that just changed
  const revalidateAll = useCallback(() => {
    return globalMutate(
      (key) => typeof key === 'string' && key.startsWith('/logs/errors?')
    );
  }, [globalMutate]);

  const doneMessage = useCallback(
    (action: ErrorBulkAction, count: number) =>
      action === 'resolve'
        ? t('logs_marked_resolved', '{{count}} marked as resolved', { count })
        : action === 'reopen'
        ? t('logs_reopened', '{{count}} reopened', { count })
        : t('logs_deleted', '{{count}} deleted', { count }),
    [t]
  );

  const run = useCallback(
    async (action: ErrorBulkAction, ids: string[] | 'matching') => {
      const count = ids === 'matching' ? data?.total || 0 : ids.length;
      if (!count) {
        return;
      }
      if (
        action === 'delete' &&
        !(await deleteDialog(
          count === 1
            ? t(
                'logs_delete_one_confirm',
                'This error is removed for good, it comes back only if it happens again.'
              )
            : t(
                'logs_delete_many_confirm',
                '{{count}} errors are removed for good, they come back only if they happen again.',
                { count }
              ),
          t('logs_delete_confirm_button', 'Delete'),
          t('logs_delete_title', 'Delete errors?'),
          undefined,
          true
        ))
      ) {
        return;
      }

      setBusy(true);
      try {
        if (ids === 'matching') {
          const res = await fetch('/logs/errors/bulk-filter', {
            method: 'POST',
            body: JSON.stringify({
              action,
              filters: { status, source, level, q, scope },
            }),
          });
          if (!res.ok) {
            throw new LogsFetchError(res.status);
          }
          const { updated } = await res.json();
          toaster.show(doneMessage(action, updated ?? count), 'success');
        } else {
          await mutate(
            async () => {
              const res = await fetch('/logs/errors/bulk', {
                method: 'POST',
                body: JSON.stringify({ ids, action }),
              });
              if (!res.ok) {
                throw new LogsFetchError(res.status);
              }
              return undefined;
            },
            {
              optimisticData: (current?: ErrorResponse) =>
                current ? applyLocally(current, ids, action, status) : current!,
              rollbackOnError: true,
              populateCache: false,
              revalidate: false,
            }
          );
          toaster.show(doneMessage(action, count), 'success');
        }
        clearSelection();
        if (ids !== 'matching' && ids.includes(expanded || '') && action === 'delete') {
          setExpanded(null);
        }
      } catch (err) {
        toaster.show(
          t('logs_action_failed', 'That did not work, nothing was changed'),
          'warning'
        );
      }
      setBusy(false);
      revalidateAll();
    },
    [data, status, source, level, q, scope, expanded, mutate, revalidateAll, clearSelection, doneMessage, toaster, t]
  );

  const exportLog = useCallback(
    async (ids?: string[]) => {
      setBusy(true);
      try {
        await download(
          `/logs/errors/export?${
            ids ? logsQuery({ ids: ids.join(','), scope }) : logsQuery(filters)
          }`,
          `error-log-${newDayjs().format('YYYY-MM-DD')}.txt`
        );
      } catch (err) {
        toaster.show(
          t('logs_download_failed', 'Could not download the log'),
          'warning'
        );
      }
      setBusy(false);
    },
    [download, filters, scope, toaster, t]
  );

  if (error?.status === 403) {
    return <NoAccess />;
  }

  const counts = data?.counts;
  const hasFilters = !!(source || level || q);

  return (
    <div
      className={clsx(
        'flex flex-col gap-[12px]',
        // room for the bulk actions bar over the last rows
        selectedCount > 0 && 'pb-[72px]'
      )}
    >
      {/* the summary strip, dark in the Mix theme */}
      <div className="mix-dark bg-newBgColorInner text-newTextColor border border-newBorder rounded-[12px] p-[12px] flex flex-wrap items-center gap-[8px]">
        <SummaryStat
          label={t('logs_open', 'Open')}
          value={counts?.open}
          active={status === 'open'}
          tone="open"
          onClick={() => setStatus('open')}
        />
        <SummaryStat
          label={t('logs_resolved', 'Resolved')}
          value={counts?.resolved}
          active={status === 'resolved'}
          tone="resolved"
          onClick={() => setStatus('resolved')}
        />
        <div className="w-[1px] h-[28px] bg-newBorder mx-[4px] mobile:hidden" />
        <div
          className="flex flex-wrap gap-[6px]"
          role="group"
          aria-label={t('logs_by_source', 'By source')}
        >
          {ERROR_SOURCES.map((value) => (
            <Chip
              key={value}
              active={source === value}
              onClick={() => setSource(source === value ? '' : value)}
              title={t('logs_filter_by_source', 'Show only this source')}
            >
              <span
                className={clsx('w-[6px] h-[6px] rounded-full', sourceDot[value])}
              />
              {t(`logs_source_${value}`, capitalize(value))}
              <span className="tabular-nums opacity-70">
                {counts?.bySource?.[value] ?? 0}
              </span>
            </Chip>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-[8px]">
        <Segmented<ErrorStatus>
          label={t('logs_status', 'Status')}
          value={status}
          onChange={setStatus}
          size="sm"
          options={[
            { value: 'open', label: t('logs_open', 'Open') },
            { value: 'resolved', label: t('logs_resolved', 'Resolved') },
            { value: 'all', label: t('all', 'All') },
          ]}
        />
        <SearchInput
          ref={searchRef}
          value={search}
          onChange={setSearch}
          label={t('logs_search_errors', 'Search errors')}
          placeholder={t('logs_search_errors', 'Search errors')}
          className="flex-1 min-w-[200px] mobile:min-w-full"
        />
        <select
          aria-label={t('logs_source', 'Source')}
          value={source}
          onChange={(e) => setSource(e.target.value)}
          className={clsx(inputClass, 'mobile:flex-1 !border-btnBorder focus:!border-btnPrimary')}
        >
          <option value="">{t('logs_all_sources', 'All sources')}</option>
          {ERROR_SOURCES.map((value) => (
            <option key={value} value={value}>
              {t(`logs_source_${value}`, capitalize(value))}
            </option>
          ))}
        </select>
        <select
          aria-label={t('logs_level', 'Level')}
          value={level}
          onChange={(e) => setLevel(e.target.value)}
          className={clsx(inputClass, 'mobile:flex-1 !border-btnBorder focus:!border-btnPrimary')}
        >
          <option value="">{t('logs_all_levels', 'All levels')}</option>
          <option value="error">{t('logs_level_error', 'Error')}</option>
          <option value="warning">{t('logs_level_warning', 'Warning')}</option>
        </select>
        {isInstanceAdmin && (
          <Segmented<'org' | 'all'>
            label={t('logs_scope', 'Scope')}
            value={scope}
            onChange={setScope}
            size="sm"
            options={[
              { value: 'org', label: t('logs_this_workspace', 'This workspace') },
              { value: 'all', label: t('logs_all_workspaces', 'All workspaces') },
            ]}
          />
        )}
        <button
          type="button"
          className={clsx(ghostButton, 'ms-auto mobile:ms-0')}
          onClick={() => exportLog()}
          disabled={busy || !data?.total}
        >
          <DownloadIcon />
          {t('logs_download_all_txt', 'Download all (.txt)')}
        </button>
      </div>

      <div
        className={clsx(
          'border border-newBorder rounded-[12px] bg-newBgColorInner shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-opacity',
          isValidating && !isLoading && 'opacity-70'
        )}
      >
        {isLoading && !data ? (
          <ListSkeleton />
        ) : error ? (
          <LoadFailed onRetry={() => mutate()} />
        ) : !items.length ? (
          <EmptyState
            icon={
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <path
                  d="m5 12.5 4.5 4.5L19 7.5"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            }
            title={
              hasFilters
                ? t('logs_errors_no_match', 'No errors match these filters')
                : status === 'open'
                ? t('logs_errors_all_clear', 'All clear, no open errors')
                : status === 'resolved'
                ? t('logs_errors_none_resolved', 'Nothing resolved yet')
                : t('logs_errors_empty', 'No errors recorded')
            }
            description={
              hasFilters
                ? t(
                    'logs_errors_no_match_description',
                    'Try another search, source or level.'
                  )
                : status === 'open'
                ? t(
                    'logs_errors_all_clear_description',
                    'Errors from the app, the API, the workers and the channels show up here as they happen.'
                  )
                : undefined
            }
          />
        ) : (
          <>
            <div className="flex items-center gap-[12px] px-[16px] h-[44px] bg-newTableHeader border-b border-newTableBorder rounded-t-[12px] text-[12px] font-[600] uppercase tracking-[0.04em] text-textItemBlur">
              <Checkbox
                checked={allOnPage || allMatching}
                indeterminate={someOnPage}
                onChange={togglePage}
                label={t('logs_select_page', 'Select all on this page')}
              />
              <div className="flex-1">{t('logs_error', 'Error')}</div>
              <div className="w-[140px] text-end mobile:hidden">
                {t('logs_last_seen', 'Last seen')}
              </div>
              <div className="w-[76px] mobile:hidden" />
            </div>

            {allOnPage && data!.total > items.length && (
              <div className="flex flex-wrap items-center justify-center gap-[8px] px-[16px] py-[8px] text-[13px] bg-boxHover border-b border-newTableBorder">
                {allMatching ? (
                  <>
                    <span>
                      {t(
                        'logs_all_matching_selected',
                        'All {{count}} matching errors are selected.',
                        { count: data!.total }
                      )}
                    </span>
                    <button
                      type="button"
                      className={clsx('font-[600] text-newTableTextFocused underline-offset-2 hover:underline rounded-[4px]', focusRing)}
                      onClick={clearSelection}
                    >
                      {t('logs_clear_selection', 'Clear selection')}
                    </button>
                  </>
                ) : (
                  <>
                    <span>
                      {t(
                        'logs_page_selected',
                        'All {{count}} on this page are selected.',
                        { count: items.length }
                      )}
                    </span>
                    <button
                      type="button"
                      className={clsx('font-[600] text-newTableTextFocused underline-offset-2 hover:underline rounded-[4px]', focusRing)}
                      onClick={() => setAllMatching(true)}
                    >
                      {t('logs_select_all_matching', 'Select all {{count}} matching', {
                        count: data!.total,
                      })}
                    </button>
                  </>
                )}
              </div>
            )}

            <ul>
              {items.map((item) => (
                <ErrorRow
                  key={item.id}
                  item={item}
                  showOrg={scope === 'all'}
                  checked={allMatching || selected.includes(item.id)}
                  onCheck={() => toggleOne(item.id)}
                  open={expanded === item.id}
                  onToggle={() =>
                    setExpanded((current) =>
                      current === item.id ? null : item.id
                    )
                  }
                  onAction={(action) => run(action, [item.id])}
                  busy={busy}
                />
              ))}
            </ul>
            <Pager
              page={page}
              pageSize={PAGE_SIZE}
              total={data!.total}
              onChange={setPage}
            />
          </>
        )}
      </div>

      {selectedCount > 0 && (
        <div
          role="toolbar"
          aria-label={t('logs_bulk_actions', 'Bulk actions')}
          className="mix-dark fixed bottom-[24px] mobile:bottom-[88px] inset-x-0 mx-auto w-fit max-w-[calc(100%-32px)] z-[50] flex items-center gap-[8px] overflow-x-auto mobile:overflow-visible mobile:flex-wrap mobile:justify-center [&>*]:shrink-0 p-[8px] ps-[16px] mobile:ps-[8px] rounded-[14px] bg-newBgColorInner text-newTextColor border border-newBorder shadow-menu animate-fadeIn"
        >
          <span className="text-[14px] font-[600] tabular-nums me-[4px] whitespace-nowrap">
            {t('logs_selected_count', '{{count}} selected', {
              count: selectedCount,
            })}
          </span>
          <button
            type="button"
            className={primaryButton}
            disabled={busy}
            onClick={() => run('resolve', allMatching ? 'matching' : selected)}
          >
            {t('logs_mark_resolved', 'Mark resolved')}
          </button>
          <button
            type="button"
            className={ghostButton}
            disabled={busy}
            onClick={() => run('reopen', allMatching ? 'matching' : selected)}
          >
            {t('logs_reopen', 'Reopen')}
          </button>
          <button
            type="button"
            className={clsx(ghostButton, 'hover:!text-red-500')}
            disabled={busy}
            onClick={() => run('delete', allMatching ? 'matching' : selected)}
          >
            {t('delete', 'Delete')}
          </button>
          <button
            type="button"
            className={ghostButton}
            disabled={busy}
            onClick={() => (allMatching ? exportLog() : exportLog(selected))}
          >
            <DownloadIcon />
            {allMatching
              ? t('logs_download_all_txt', 'Download all (.txt)')
              : t('logs_download_selected_txt', 'Download selected (.txt)')}
          </button>
          <button
            type="button"
            className={clsx(ghostButton, 'border-transparent')}
            onClick={clearSelection}
            title={t('logs_esc_hint', 'Esc')}
          >
            {t('logs_clear_selection', 'Clear selection')}
          </button>
        </div>
      )}
    </div>
  );
};

const SummaryStat: FC<{
  label: string;
  value?: number;
  active: boolean;
  tone: 'open' | 'resolved';
  onClick: () => void;
}> = ({ label, value, active, tone, onClick }) => (
  <button
    type="button"
    aria-pressed={active}
    onClick={onClick}
    className={clsx(
      'flex items-center gap-[10px] h-[44px] px-[14px] rounded-[10px] border transition-colors',
      focusRing,
      active
        ? 'border-newTableTextFocused bg-boxFocused'
        : 'border-btnBorder bg-btnSimple hover:bg-btnHover'
    )}
  >
    <span
      className={clsx(
        'w-[8px] h-[8px] rounded-full',
        tone === 'open' ? 'bg-red-500' : 'bg-green-500'
      )}
    />
    <span className="text-[13px] text-textItemBlur">{label}</span>
    <span className="font-heading text-[20px] font-[700] tabular-nums">
      {value ?? '–'}
    </span>
  </button>
);

const Checkbox: FC<{
  checked: boolean;
  indeterminate?: boolean;
  onChange: () => void;
  label: string;
}> = ({ checked, indeterminate, onChange, label }) => {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.indeterminate = !!indeterminate;
    }
  }, [indeterminate]);
  return (
    <input
      ref={ref}
      type="checkbox"
      aria-label={label}
      checked={checked}
      onChange={onChange}
      onClick={(e) => e.stopPropagation()}
      className="w-[16px] h-[16px] shrink-0 cursor-pointer accent-btnPrimary rounded-[4px] outline-none focus-visible:ring-2 focus-visible:ring-btnPrimary dark:[color-scheme:dark]"
    />
  );
};

// The same error of several channels is one row, with the last one it happened to
const useErrorChannelText = (item: ErrorItem) => {
  const t = useT();
  const channel = errorChannel(item);
  return channel && item.count > 1
    ? t('logs_last_channel', 'Last time: {{channel}}', {
        channel,
        interpolation: { escapeValue: false },
      })
    : channel;
};

const ErrorRow: FC<{
  item: ErrorItem;
  showOrg: boolean;
  checked: boolean;
  onCheck: () => void;
  open: boolean;
  onToggle: () => void;
  onAction: (action: ErrorBulkAction) => void;
  busy: boolean;
}> = ({ item, showOrg, checked, onCheck, open, onToggle, onAction, busy }) => {
  const t = useT();
  const firstLine = item.message.split('\n')[0];
  const channel = useErrorChannelText(item);
  const who = [
    item.user?.name || item.user?.email,
    showOrg ? item.organization?.name : undefined,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <li
      className={clsx(
        'group border-b border-newTableBorder last:border-b-0',
        checked && 'bg-boxHover'
      )}
    >
      <div className="flex items-start gap-[12px] px-[16px] py-[12px] hover:bg-boxHover">
        <div className="pt-[3px]">
          <Checkbox
            checked={checked}
            onChange={onCheck}
            label={t('logs_select_error', 'Select this error')}
          />
        </div>
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className={clsx(
            'flex-1 min-w-0 flex mobile:flex-col gap-[12px] mobile:gap-[6px] text-start rounded-[6px]',
            focusRing
          )}
        >
          <div className="flex-1 min-w-0 flex flex-col gap-[6px]">
            <div className="flex flex-wrap items-center gap-[6px] text-[12px]">
              <span
                className={clsx(
                  'w-[8px] h-[8px] rounded-full shrink-0',
                  item.level === 'warning' ? 'bg-amber-500' : 'bg-red-500'
                )}
                title={
                  item.level === 'warning'
                    ? t('logs_level_warning', 'Warning')
                    : t('logs_level_error', 'Error')
                }
              />
              <span className="inline-flex items-center gap-[5px] border border-newTableBorder rounded-full px-[8px] leading-[18px] text-textItemBlur">
                {item.platform ? (
                  <PlatformIcon
                    identifier={item.platform}
                    size={12}
                    iconClassName="rounded-[3px]"
                  />
                ) : (
                  <span
                    className={clsx(
                      'w-[6px] h-[6px] rounded-full',
                      sourceDot[item.source]
                    )}
                  />
                )}
                {t(`logs_source_${item.source}`, capitalize(item.source))}
                {!!item.platform && (
                  <span className="opacity-80">· {item.platform}</span>
                )}
              </span>
              {item.count > 1 && (
                <span
                  className="rounded-full px-[7px] leading-[18px] bg-newBgLineColor text-newTextColor font-[600] tabular-nums"
                  title={t('logs_occurrences', '{{count}} times', {
                    count: item.count,
                  })}
                >
                  ×{item.count}
                </span>
              )}
              {!!item.statusCode && (
                <span className="font-mono text-textItemBlur">
                  {item.method} {item.statusCode}
                </span>
              )}
              {item.resolved && (
                <span className="inline-flex items-center gap-[4px] rounded-full px-[8px] leading-[18px] border border-green-500/40 text-green-700 dark:text-green-400">
                  {t('logs_resolved', 'Resolved')}
                </span>
              )}
            </div>
            <div
              className={clsx(
                'text-[14px] text-newTextColor break-words',
                !open && 'line-clamp-2'
              )}
            >
              {firstLine}
            </div>
            {!!channel && (
              <div className="text-[13px] text-textItemBlur break-words">
                {channel}
              </div>
            )}
          </div>
          <div className="w-[140px] mobile:w-auto shrink-0 flex flex-col items-end mobile:flex-row mobile:items-center mobile:gap-[8px] gap-[2px] text-[12px] text-textItemBlur">
            <span className="text-newTextColor">
              <RelativeTime
                date={item.lastSeen}
                prefix={`${t('logs_first_seen', 'First seen')} ${newDayjs(
                  item.firstSeen
                ).format('ddd, D MMM YYYY HH:mm:ss')} ·  ${t(
                  'logs_last_seen',
                  'Last seen'
                )}`}
              />
            </span>
            {!!who && <span className="truncate max-w-full">{who}</span>}
          </div>
        </button>
        <div className="w-[76px] flex justify-end gap-[4px] opacity-0 group-hover:opacity-100 focus-within:opacity-100 mobile:opacity-100 mobile:w-auto">
          <IconButton
            label={
              item.resolved
                ? t('logs_reopen', 'Reopen')
                : t('logs_mark_resolved', 'Mark resolved')
            }
            disabled={busy}
            onClick={() => onAction(item.resolved ? 'reopen' : 'resolve')}
          >
            {item.resolved ? (
              <path
                d="M4 12a8 8 0 1 0 2.34-5.66M4 4v4h4"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : (
              <path
                d="m5 12.5 4.5 4.5L19 7.5"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
          </IconButton>
          <IconButton
            label={t('delete', 'Delete')}
            disabled={busy}
            danger
            onClick={() => onAction('delete')}
          >
            <path
              d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </IconButton>
        </div>
      </div>
      {open && <ErrorDetails item={item} />}
    </li>
  );
};

const IconButton: FC<{
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  children: React.ReactNode;
}> = ({ label, onClick, disabled, danger, children }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    disabled={disabled}
    onClick={onClick}
    className={clsx(
      'w-[32px] h-[32px] rounded-[8px] flex items-center justify-center text-textItemBlur hover:bg-newBgLineColor disabled:opacity-50',
      danger ? 'hover:text-red-500' : 'hover:text-newTextColor',
      focusRing
    )}
  >
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      {children}
    </svg>
  </button>
);

const CopyButton: FC<{ text: string; label: string }> = ({ text, label }) => {
  const t = useT();
  const toaster = useToaster();
  return (
    <button
      type="button"
      className={clsx(ghostButton, 'h-[30px] px-[10px] text-[12px]')}
      onClick={() => {
        copy(text);
        toaster.show(t('copied_to_clipboard', 'Copied to clipboard'), 'success');
      }}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M9 9h10v12H9V9Zm-4 6H4V3h11v1"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {label}
    </button>
  );
};

const ErrorDetails: FC<{ item: ErrorItem }> = ({ item }) => {
  const t = useT();
  const channel = useErrorChannelText(item);
  // the address of an error of the app is where it happened, not a post
  const isPost = !!item.extra?.postId && isWebUrl(item.url);
  const extra = useMemo(
    () =>
      item.extra && Object.keys(item.extra).length
        ? JSON.stringify(item.extra, null, 2)
        : '',
    [item.extra]
  );
  const format = (date?: string) =>
    date ? newDayjs(date).format('ddd, D MMM YYYY HH:mm:ss') : undefined;

  return (
    <div className="mx-[16px] mb-[14px] ms-[44px] mobile:ms-[16px] rounded-[10px] border border-newTableBorder bg-newBgColor p-[16px] flex flex-col gap-[14px] animate-fadeIn">
      <div className="flex flex-wrap items-start justify-between gap-[8px]">
        <div className="font-mono text-[13px] whitespace-pre-wrap break-words min-w-0 flex-1">
          {item.message}
        </div>
        <CopyButton
          text={errorAsText(item)}
          label={t('logs_copy_as_text', 'Copy as text')}
        />
      </div>

      <DetailGrid
        items={[
          { label: t('logs_first_seen', 'First seen'), value: format(item.firstSeen) },
          { label: t('logs_last_seen', 'Last seen'), value: format(item.lastSeen) },
          {
            label: t('logs_occurrences_label', 'Occurrences'),
            value: String(item.count),
          },
          { label: t('channel_label', 'Channel'), value: channel },
          isPost
            ? {
                label: t('post', 'Post'),
                value: (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={clsx(
                      ghostButton,
                      '!inline-flex h-[30px] px-[10px] text-[12px]'
                    )}
                  >
                    {t('open_the_post', 'Open the post')}
                  </a>
                ),
              }
            : { label: t('logs_url', 'URL'), value: item.url, mono: true },
          {
            label: t('logs_request', 'Request'),
            value:
              item.method || item.statusCode
                ? [item.method, item.statusCode].filter(Boolean).join(' ')
                : undefined,
            mono: true,
          },
          { label: t('logs_platform', 'Platform'), value: item.platform },
          {
            label: t('logs_user', 'User'),
            value: item.user
              ? `${item.user.name || ''} <${item.user.email}>`.trim()
              : undefined,
          },
          {
            label: t('logs_workspace', 'Workspace'),
            value: item.organization?.name || t('logs_system', 'System'),
          },
          {
            label: t('logs_resolved', 'Resolved'),
            value: item.resolved
              ? [format(item.resolvedAt), item.resolvedBy?.name]
                  .filter(Boolean)
                  .join(' · ') || t('yes', 'Yes')
              : undefined,
          },
          {
            label: t('logs_fingerprint', 'Fingerprint'),
            value: item.fingerprint,
            mono: true,
          },
        ]}
      />

      {!!item.stack && (
        <CodeBlock
          title={t('logs_stack', 'Stack trace')}
          text={item.stack}
          copyLabel={t('copy', 'Copy')}
        />
      )}
      {!!extra && (
        <CodeBlock
          title={t('logs_extra', 'Extra')}
          text={extra}
          copyLabel={t('copy', 'Copy')}
        />
      )}
    </div>
  );
};

const CodeBlock: FC<{ title: string; text: string; copyLabel: string }> = ({
  title,
  text,
  copyLabel,
}) => (
  <div className="flex flex-col gap-[6px] min-w-0">
    <div className="flex items-center justify-between gap-[8px]">
      <div className="text-[12px] font-[600] uppercase tracking-[0.04em] text-textItemBlur">
        {title}
      </div>
      <CopyButton text={text} label={copyLabel} />
    </div>
    <pre
      tabIndex={0}
      className={clsx(
        'font-mono text-[12px] leading-[18px] bg-newBgColorInner border border-newTableBorder rounded-[8px] p-[12px] max-h-[320px] overflow-auto whitespace-pre',
        focusRing
      )}
    >
      {text}
    </pre>
  </div>
);
