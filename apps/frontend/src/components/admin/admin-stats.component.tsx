'use client';

import React, { FC, useCallback, useState } from 'react';
import useSWR from 'swr';
import clsx from 'clsx';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { Button } from '@gitroom/react/form/button';
import { LoadingComponent } from '@gitroom/frontend/components/layout/loading';

interface PerSocial {
  provider: string;
  count: number;
}

interface StatsBlock {
  total: number;
  perSocial: PerSocial[];
}

interface StatsResponse {
  from: string;
  to: string;
  errors: StatsBlock;
  posts: StatsBlock;
  connected: StatsBlock;
  publishingAccounts?: StatsBlock;
  scheduledAccounts?: StatsBlock;
  publishingChannels?: StatsBlock;
  scheduledChannels?: StatsBlock;
  activeOrgsBySource?: StatsBlock;
  connectedClients?: StatsBlock;
}

const isoDaysAgo = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
};

const today = () => new Date().toISOString().slice(0, 10);

const startOfWeek = () => {
  const d = new Date();
  // ISO week: Monday = 0
  const day = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - day);
  return d.toISOString().slice(0, 10);
};

const startOfMonth = () => {
  const d = new Date();
  d.setDate(1);
  return d.toISOString().slice(0, 10);
};

const PRESETS: { label: string; range: () => { from: string; to: string } }[] = [
  { label: 'Today', range: () => ({ from: today(), to: today() }) },
  { label: 'This week', range: () => ({ from: startOfWeek(), to: today() }) },
  { label: 'This month', range: () => ({ from: startOfMonth(), to: today() }) },
  { label: 'Last 7 days', range: () => ({ from: isoDaysAgo(7), to: today() }) },
  { label: 'Last 30 days', range: () => ({ from: isoDaysAgo(30), to: today() }) },
];

const useStats = (params: {
  from: string;
  to: string;
  unknownOnly: boolean;
}) => {
  const fetch = useFetch();
  const query = new URLSearchParams({
    from: params.from,
    to: params.to,
    ...(params.unknownOnly ? { unknownOnly: 'true' } : {}),
  });
  const key = `/admin/stats?${query.toString()}`;
  return useSWR<StatsResponse>(
    key,
    async (url: string) => {
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error('Failed to load stats');
      }
      return res.json();
    },
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
    }
  );
};

const card =
  'bg-newBgColorInner border border-newBorder rounded-[12px] shadow-[0_1px_2px_rgba(16,24,40,0.04)]';

const fieldClass =
  'h-[40px] bg-newBgColorInner border border-newBorder rounded-[10px] px-[12px] text-[14px] text-newTextColor outline-none transition-shadow focus:border-btnPrimary focus:ring-[3px] focus:ring-brand-blue/15 dark:[color-scheme:dark]';

const SummaryCard: FC<{ label: string; value: number }> = ({
  label,
  value,
}) => (
  <div className={`${card} p-[16px] flex flex-col justify-between gap-[8px] min-w-0`}>
    <div className="text-[13px] font-[500] text-textItemBlur line-clamp-2 min-h-[20px]">
      {label}
    </div>
    <div className="font-heading text-[28px] leading-[32px] font-[650] tracking-[-0.02em] tabular-nums">
      {value.toLocaleString()}
    </div>
  </div>
);

const PerSocialTable: FC<{ title: string; block: StatsBlock }> = ({
  title,
  block,
}) => {
  const max = Math.max(1, ...block.perSocial.map((row) => row.count));
  return (
    <div className={`${card} overflow-hidden min-w-0`}>
      <div className="px-[16px] py-[14px] text-[14px] font-[600] border-b border-newTableBorder">
        {title}
      </div>
      <div className="grid grid-cols-[1fr_90px] gap-[12px] px-[16px] h-[32px] items-center bg-newTableHeader text-[12px] uppercase tracking-[0.04em] text-textItemBlur border-b border-newTableBorder">
        <div>Name</div>
        <div className="text-end">Count</div>
      </div>
      {block.perSocial.length === 0 ? (
        <div className="px-[16px] py-[14px] text-[13px] text-textItemBlur">
          No data for this timeframe.
        </div>
      ) : (
        block.perSocial.map((row) => (
          <div
            key={row.provider}
            className="relative grid grid-cols-[1fr_90px] gap-[12px] px-[16px] h-[40px] items-center text-[14px] border-b border-newTableBorder last:border-b-0 hover:bg-boxHover transition-colors"
          >
            <div className="flex items-center gap-[10px] min-w-0">
              <div className="h-[6px] w-[48px] shrink-0 rounded-full bg-newBgLineColor overflow-hidden">
                <div
                  className="h-full rounded-full bg-newChart1"
                  style={{ width: `${Math.max((row.count / max) * 100, 4)}%` }}
                />
              </div>
              <div className="capitalize truncate">{row.provider}</div>
            </div>
            <div className="text-end tabular-nums font-[500]">
              {row.count.toLocaleString()}
            </div>
          </div>
        ))
      )}
    </div>
  );
};

export const AdminStatsComponent: FC = () => {
  const user = useUser();

  const [fromInput, setFromInput] = useState(today());
  const [toInput, setToInput] = useState(today());
  const [range, setRange] = useState({ from: today(), to: today() });
  const [unknownOnly, setUnknownOnly] = useState(false);

  const { data, isLoading, error } = useStats({ ...range, unknownOnly });

  const applyRange = useCallback((next: { from: string; to: string }) => {
    setFromInput(next.from);
    setToInput(next.to);
    setRange(next);
  }, []);

  if (!user?.isSuperAdmin) {
    return (
      <div className="text-[14px] text-textItemBlur">
        You do not have access to this page.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-[20px] text-newTextColor w-full max-w-[1280px] mx-auto">
      <div className="flex items-center justify-between gap-[12px] flex-wrap">
        <div className="flex flex-col gap-[2px]">
          <div className="font-heading text-[16px] font-[600]">Admin Stats</div>
          {data && (
            <div className="text-[13px] text-textItemBlur tabular-nums">
              {new Date(data.from).toLocaleDateString()} —{' '}
              {new Date(data.to).toLocaleDateString()}
            </div>
          )}
        </div>
        <div className="inline-flex p-[3px] gap-[2px] rounded-[10px] bg-newBgLineColor max-w-full overflow-x-auto">
          {PRESETS.map((preset) => {
            const next = preset.range();
            const active = range.from === next.from && range.to === next.to;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyRange(next)}
                className={clsx(
                  'h-[30px] px-[12px] rounded-[8px] text-[13px] font-[500] cursor-pointer whitespace-nowrap transition-colors',
                  active
                    ? 'bg-newBgColorInner text-newTextColor shadow-[0_1px_2px_rgba(16,24,40,0.08)]'
                    : 'text-textItemBlur hover:text-newTextColor'
                )}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className={`${card} flex flex-wrap gap-[12px] items-end p-[16px]`}>
        <label className="flex flex-col gap-[6px]">
          <span className="text-[13px] font-[500] text-textItemBlur">From</span>
          <input
            type="date"
            value={fromInput}
            max={toInput}
            onChange={(e) => setFromInput(e.target.value)}
            className={fieldClass}
          />
        </label>
        <label className="flex flex-col gap-[6px]">
          <span className="text-[13px] font-[500] text-textItemBlur">To</span>
          <input
            type="date"
            value={toInput}
            min={fromInput}
            max={today()}
            onChange={(e) => setToInput(e.target.value)}
            className={fieldClass}
          />
        </label>
        <Button
          onClick={() => setRange({ from: fromInput, to: toInput })}
          disabled={!fromInput || !toInput || fromInput > toInput}
        >
          Apply
        </Button>

        <label
          className="flex items-center gap-[8px] text-[14px] cursor-pointer h-[40px] ms-[4px]"
          title='Only count errors whose message matches "message":"Unknown Error" (affects the error stats only)'
        >
          <input
            type="checkbox"
            checked={unknownOnly}
            onChange={(e) => setUnknownOnly(e.target.checked)}
            className="w-[16px] h-[16px] accent-btnPrimary dark:[color-scheme:dark]"
          />
          Unknown errors only
        </label>
      </div>

      {isLoading ? (
        <LoadingComponent />
      ) : error || !data ? (
        <div className={`${card} p-[16px] text-[14px] text-red-600 dark:text-red-400`}>
          Failed to load stats.
        </div>
      ) : (
        <div className="flex flex-col gap-[20px]">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-[12px] mobile:grid-cols-2">
            <SummaryCard label="Total posts published" value={data.posts.total} />
            <SummaryCard
              label="Total connected accounts"
              value={data.connected.total}
            />
            <SummaryCard
              label={unknownOnly ? 'Total unknown errors' : 'Total errors'}
              value={data.errors.total}
            />
            {data.publishingChannels && (
              <SummaryCard
                label="Unique channels - published (all platforms combined)"
                value={data.publishingChannels.total}
              />
            )}
            {data.scheduledChannels && (
              <SummaryCard
                label="Unique channels - scheduled (all platforms combined)"
                value={data.scheduledChannels.total}
              />
            )}
            {data.publishingAccounts && (
              <SummaryCard
                label="Unique users - published (all platforms combined)"
                value={data.publishingAccounts.total}
              />
            )}
            {data.scheduledAccounts && (
              <SummaryCard
                label="Unique users - scheduled (all platforms combined)"
                value={data.scheduledAccounts.total}
              />
            )}
            {data.activeOrgsBySource && (
              <SummaryCard
                label="Unique users - active (all sources combined)"
                value={data.activeOrgsBySource.total}
              />
            )}
            {data.connectedClients && (
              <SummaryCard
                label="Connected clients (all clients combined)"
                value={data.connectedClients.total}
              />
            )}
          </div>

          <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-[16px] items-start">
            <PerSocialTable title="Posts published per social" block={data.posts} />
            <PerSocialTable
              title="Connected accounts per social"
              block={data.connected}
            />
            <PerSocialTable
              title={
                unknownOnly ? 'Unknown errors per social' : 'Errors per social'
              }
              block={data.errors}
            />
            {data.publishingChannels && (
              <PerSocialTable
                title="Unique channels - published"
                block={data.publishingChannels}
              />
            )}
            {data.scheduledChannels && (
              <PerSocialTable
                title="Unique channels - scheduled"
                block={data.scheduledChannels}
              />
            )}
            {data.publishingAccounts && (
              <PerSocialTable
                title="Unique users - published"
                block={data.publishingAccounts}
              />
            )}
            {data.scheduledAccounts && (
              <PerSocialTable
                title="Unique users - scheduled"
                block={data.scheduledAccounts}
              />
            )}
            {data.activeOrgsBySource && (
              <PerSocialTable
                title="Active users per source"
                block={data.activeOrgsBySource}
              />
            )}
            {data.connectedClients && (
              <PerSocialTable
                title="Connected clients per name"
                block={data.connectedClients}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
};
