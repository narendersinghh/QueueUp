import { FC, useCallback, useMemo, useState } from 'react';
import { Integration } from '@prisma/client';
import useSWR from 'swr';
import clsx from 'clsx';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useReconnectChannel } from '@gitroom/frontend/components/layout/use.reconnect.channel';
import {
  AnalyticsMetric,
  MetricTile,
  formatMetric,
  isSeries,
  metricTotal,
} from '@gitroom/frontend/components/platform-analytics/analytics.metric';
import { AnalyticsChart } from '@gitroom/frontend/components/platform-analytics/analytics.chart';
import { BreakdownPanels } from '@gitroom/frontend/components/platform-analytics/analytics.breakdowns';
import { LoadFailed } from '@gitroom/frontend/components/logs/logs.ui';
import { TopPosts } from '@gitroom/frontend/components/platform-analytics/analytics.top.posts';

// Headline numbers on top (fewer on phones), the rest in the "More metrics" list
const MAX_TILES = 5;
const MAX_MOBILE_TILES = 4;

// one look for every card of the page
export const analyticsCard =
  'bg-newBgColorInner border border-newBorder rounded-[12px] shadow-[0_1px_2px_rgba(16,24,40,0.04)]';

const Skeleton: FC = () => (
  <div className="flex flex-col gap-[16px]" aria-busy="true">
    <div className="grid grid-cols-4 mobile:grid-cols-2 gap-[12px]">
      {[0, 1, 2, 3].map((tile) => (
        <div
          key={tile}
          className={clsx(analyticsCard, 'h-[112px] p-[16px] flex flex-col gap-[12px]')}
        >
          <div className="h-[10px] w-[50%] rounded-[4px] bg-newBgLineColor animate-pulse" />
          <div className="h-[26px] w-[70%] rounded-[6px] bg-newBgLineColor animate-pulse" />
          <div className="h-[10px] w-[40%] rounded-[4px] bg-newBgLineColor animate-pulse" />
        </div>
      ))}
    </div>
    <div className={clsx(analyticsCard, 'h-[380px] mobile:h-[280px] p-[20px] mobile:p-[16px]')}>
      <div className="h-full rounded-[8px] bg-newBgLineColor animate-pulse" />
    </div>
  </div>
);

const EmptyState: FC<{ onRefresh: () => void; loggedOut: boolean }> = ({
  onRefresh,
  loggedOut,
}) => {
  const t = useT();

  return (
    <div
      className={clsx(
        analyticsCard,
        'flex flex-col items-center justify-center text-center gap-[8px] py-[56px] px-[24px]'
      )}
    >
      <div className="w-[40px] h-[40px] mb-[8px] rounded-[10px] bg-boxFocused text-textItemFocused flex items-center justify-center">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3 3v18h18" />
          <path d="M7 15l4-4 3 3 5-6" />
        </svg>
      </div>
      <div className="font-heading text-[16px] font-[600]">
        {loggedOut
          ? t('analytics_logged_out_title', 'This channel is disconnected')
          : t('analytics_no_data_title', 'No data for this period')}
      </div>
      <p className="text-[14px] text-textItemBlur max-w-[420px]">
        {loggedOut
          ? t(
              'analytics_logged_out_description',
              'Its login ended, so its numbers can’t be loaded and its posts can’t go out. Reconnect it to go on.'
            )
          : t(
          'no_analytics_to_show_for_this_channel',
          'No analytics to show for this channel. If you expected to see data, try reconnecting the channel.'
        )}
      </p>
      <button
        type="button"
        onClick={onRefresh}
        className="mt-[12px] inline-flex items-center gap-[8px] h-[40px] px-[16px] rounded-[10px] bg-btnPrimary text-white text-[14px] font-[600] hover:brightness-[1.15] transition-[filter]"
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M23 4v6h-6M1 20v-6h6" />
          <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
        </svg>
        {t('reconnect_channel', 'Reconnect channel')}
      </button>
    </div>
  );
};

export const RenderAnalytics: FC<{
  integration: Integration;
  date: number;
}> = (props) => {
  const { integration, date } = props;
  const fetch = useFetch();
  const t = useT();

  const load = useCallback(async () => {
    const response = await fetch(`/analytics/${integration.id}?date=${date}`);
    if (!response.ok) {
      throw new Error('Could not load the analytics');
    }
    return response.json();
  }, [integration, date]);

  // the platform refuses every call for a channel whose login ended
  const { data, error, isLoading, mutate } = useSWR(
    integration.refreshNeeded ? null : `/analytics-${integration?.id}-${date}`,
    load,
    {
      refreshInterval: 0,
      refreshWhenHidden: false,
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      revalidateIfStale: false,
      refreshWhenOffline: false,
      revalidateOnMount: true,
      shouldRetryOnError: false,
    }
  );

  const reconnect = useReconnectChannel();

  const metrics: AnalyticsMetric[] = useMemo(
    () => (Array.isArray(data) ? data : []),
    [data]
  );

  // metrics with a point per day first, they can drive the chart
  const ordered = useMemo(
    () => [
      ...metrics.filter((metric) => isSeries(metric)),
      ...metrics.filter((metric) => !isSeries(metric)),
    ],
    [metrics]
  );
  const tiles = ordered.slice(0, MAX_TILES);
  // the tiles phones don't show join the list there
  const rest = ordered.slice(MAX_MOBILE_TILES);

  const [selected, setSelected] = useState<string>();
  const chartMetric =
    ordered.find((metric) => metric.label === selected && isSeries(metric)) ||
    ordered.find((metric) => isSeries(metric));

  if (isLoading) {
    return <Skeleton />;
  }

  if (error && !metrics.length) {
    return (
      <div className={analyticsCard}>
        <LoadFailed
          title={t('could_not_load_analytics', 'Could not load the numbers')}
          onRetry={() => mutate()}
        />
      </div>
    );
  }

  if (!metrics.length) {
    return (
      <EmptyState
        loggedOut={integration.refreshNeeded}
        onRefresh={() => reconnect(integration as any)}
      />
    );
  }

  return (
    <div className="flex flex-col gap-[16px] min-w-0">
      <div
        className={clsx(
          'grid gap-[12px] mobile:grid-cols-2',
          [
            '',
            'grid-cols-1',
            'grid-cols-2',
            'grid-cols-3',
            'grid-cols-4',
            'grid-cols-5',
          ][tiles.length]
        )}
      >
        {tiles.map((metric, index) => (
          <MetricTile
            key={metric.label}
            className={clsx(
              index >= MAX_MOBILE_TILES && 'mobile:hidden',
              // an odd last tile on phones takes the whole row
              index === Math.min(tiles.length, MAX_MOBILE_TILES) - 1 &&
                index % 2 === 0 &&
                'mobile:col-span-2'
            )}
            metric={metric}
            selected={chartMetric?.label === metric.label}
            onClick={
              isSeries(metric) ? () => setSelected(metric.label) : undefined
            }
          />
        ))}
      </div>

      {chartMetric && (
        <div className={clsx(analyticsCard, 'p-[20px] mobile:p-[16px]')}>
          <AnalyticsChart metric={chartMetric} />
        </div>
      )}

      <BreakdownPanels metrics={metrics} />

      {!!rest.length && (
        <div
          className={clsx(
            analyticsCard,
            'flex flex-col gap-[12px] p-[20px] mobile:p-[16px]',
            ordered.length <= MAX_TILES && 'hidden mobile:flex'
          )}
        >
          <div className="text-[14px] font-[600]">
            {t('analytics_more_metrics', 'More metrics')}
          </div>
          <div className="grid grid-cols-3 mobile:grid-cols-2 gap-x-[24px] gap-y-[4px]">
            {rest.map((metric, index) => {
              const value = metricTotal(metric);
              // a tile on wide screens, in this list on phones only
              const tileOnDesktop = index < MAX_TILES - MAX_MOBILE_TILES;
              const content = (
                <>
                  <span className="truncate text-textItemBlur">
                    {metric.label}
                  </span>
                  <span
                    className="tabular-nums font-[500]"
                    title={formatMetric(value, metric, false)}
                  >
                    {formatMetric(value, metric)}
                  </span>
                </>
              );
              const className = clsx(
                'flex items-center justify-between gap-[12px] h-[40px] px-[10px] -mx-[2px] border-b border-newTableBorder text-[14px] text-start',
                tileOnDesktop && 'hidden mobile:flex'
              );

              return isSeries(metric) ? (
                <button
                  type="button"
                  key={metric.label}
                  onClick={() => setSelected(metric.label)}
                  className={clsx(
                    className,
                    'rounded-[8px] hover:bg-boxHover transition-colors',
                    chartMetric?.label === metric.label &&
                      'bg-boxFocused text-textItemFocused border-transparent'
                  )}
                >
                  {content}
                </button>
              ) : (
                <div key={metric.label} className={className}>
                  {content}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <TopPosts integrationId={integration.id} date={date} />
    </div>
  );
};
