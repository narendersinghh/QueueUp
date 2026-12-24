import { FC } from 'react';
import clsx from 'clsx';
import dayjs from 'dayjs';
import { useT } from '@gitroom/react/translation/get.transation.service.client';

export interface AnalyticsBreakdownItem {
  label: string;
  values: Array<{ label: string; total: string | number }>;
}

// A metric as the analytics endpoints return it
export interface AnalyticsMetric {
  label: string;
  data: Array<{ total: string | number; date: string }>;
  percentageChange?: number;
  average?: boolean;
  ratio?: boolean;
  unit?: 'seconds';
  notDaily?: boolean;
  aggregation?: 'sum' | 'average' | 'latest';
  breakdowns?: AnalyticsBreakdownItem[];
  total?: string;
  previous?: { total: string; from: string; to: string };
}

// A metric with a point per day can drive the chart, a period total can't
export const isSeries = (metric: AnalyticsMetric) =>
  (metric.data?.length || 0) > 1 && !metric.notDaily;

// The metric's value for the whole period. The service sends it as `total`,
// a response cached before it did gets the same rule here.
export const metricTotal = (metric: AnalyticsMetric): number => {
  if (metric.total !== undefined && metric.total !== '') {
    return Number(metric.total) || 0;
  }

  const values = (metric.data || [])
    .map((point) => Number(point.total))
    .filter((point) => Number.isFinite(point));
  if (!values.length) {
    return 0;
  }

  if (metric.aggregation === 'latest') {
    return values[values.length - 1];
  }

  const sum = values.reduce((all, point) => all + point, 0);
  return metric.average || metric.aggregation === 'average'
    ? sum / values.length
    : sum;
};

// Dec 15 – Dec 21
export const formatPeriod = (from: string, to: string) =>
  `${dayjs(from).format('MMM D')} – ${dayjs(to).format('MMM D')}`;

// 284K in tiles and lists, the exact value in titles and tooltips
export const formatMetric = (
  value: number,
  metric: Pick<AnalyticsMetric, 'average' | 'ratio' | 'unit'>,
  compact = true
) => {
  // a 0-1 ratio is shown as a percentage
  if (metric.ratio) {
    return `${(Number(value || 0) * 100).toFixed(2)}%`;
  }
  if (metric.average) {
    return `${Number(value || 0).toFixed(2)}%`;
  }

  // 20 s, 1 min 20 s
  if (metric.unit === 'seconds') {
    const seconds = Math.round(Number(value || 0));
    const minutes = Math.floor(seconds / 60);
    return [
      ...(minutes ? [`${minutes} min`] : []),
      ...(seconds % 60 || !minutes ? [`${seconds % 60} s`] : []),
    ].join(' ');
  }

  // counts have no decimals: an average of 934.9 people is 935. Under 1 it
  // keeps one, 0.3 a day is not 0
  const count = Number(value || 0);
  return new Intl.NumberFormat(undefined, {
    ...(compact ? { notation: 'compact' } : {}),
    maximumFractionDigits: 1,
  }).format(Math.abs(count) < 1 ? count : Math.round(count));
};

// What the value of a metric with a point per day is, when it is not the total
const useMetricMeaning = (metric: AnalyticsMetric) => {
  const t = useT();
  if (!isSeries(metric)) {
    return '';
  }
  if (metric.aggregation === 'latest') {
    return t('analytics_latest', 'Latest value');
  }
  if (metric.average || metric.unit) {
    return t('analytics_average', 'Average');
  }
  return metric.aggregation === 'average'
    ? t('analytics_average_per_day', 'Average per day')
    : '';
};

// The line under a tile's value: the change against the previous period
// when the platform gave one, otherwise what the value means
const TileContext: FC<{ metric: AnalyticsMetric; value: number }> = ({
  metric,
  value,
}) => {
  const t = useT();
  const meaning = useMetricMeaning(metric);
  const previous = metric.previous ? Number(metric.previous.total) : 0;

  if (metric.previous && previous) {
    const change = ((value - previous) / previous) * 100;
    return (
      <>
        <span
          className={clsx(
            'inline-flex items-center gap-[2px] h-[20px] px-[6px] rounded-full text-[12px] font-[600] whitespace-nowrap shrink-0 tabular-nums',
            change >= 0
              ? 'text-[#067647] bg-[#12b76a]/[0.12] dark:text-[#47cd89]'
              : 'text-[#b42318] bg-[#f04438]/[0.12] dark:text-[#f97066]'
          )}
        >
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={change >= 0 ? undefined : 'rotate-180'}
          >
            <path d="M12 19V5M5 12l7-7 7 7" />
          </svg>
          {Math.abs(change) >= 1000 ? '>999' : Math.abs(change).toFixed(1)}%
        </span>
        <span
          className="truncate"
          title={formatPeriod(metric.previous.from, metric.previous.to)}
        >
          {t('analytics_vs_previous', 'vs. {{value}}', {
            value: formatMetric(previous, metric),
          })}
        </span>
      </>
    );
  }

  if (isSeries(metric)) {
    if (meaning) {
      return <>{meaning}</>;
    }
    return (
      <>
        {t('analytics_per_day', '{{value}} per day', {
          value: formatMetric(value / metric.data.length, metric),
        })}
      </>
    );
  }

  // the biggest part of the first split, when the metric has one
  const parts = metric.breakdowns?.[0]?.values || [];
  const sum = parts.reduce((all, part) => all + (Number(part.total) || 0), 0);
  const biggest = [...parts].sort(
    (a, b) => (Number(b.total) || 0) - (Number(a.total) || 0)
  )[0];
  if (biggest && sum) {
    const share = Math.round(((Number(biggest.total) || 0) / sum) * 100);
    return <>{`${biggest.label} ${share}%`}</>;
  }

  return null;
};

// One headline number. A metric with a point per day is a button that shows
// itself in the chart.
export const MetricTile: FC<{
  metric: AnalyticsMetric;
  selected?: boolean;
  onClick?: () => void;
  className?: string;
}> = ({ metric, selected, onClick, className: extraClassName }) => {
  const value = metricTotal(metric);
  const meaning = useMetricMeaning(metric);
  const className = clsx(
    extraClassName,
    'relative flex flex-col gap-[8px] p-[16px] min-w-0 text-start bg-newBgColorInner border rounded-[12px] shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-colors',
    selected
      ? 'border-newTableTextFocused ring-[3px] ring-brand-blue/10'
      : 'border-newBorder',
    onClick && !selected && 'cursor-pointer hover:border-newSep'
  );

  const content = (
    <>
      <div className="flex items-center gap-[6px] text-[13px] font-[500] text-textItemBlur min-w-0">
        <span className="truncate">{metric.label}</span>
        {selected && (
          <span className="ms-auto w-[6px] h-[6px] rounded-full bg-newTableTextFocused shrink-0" />
        )}
      </div>
      <div
        className="font-heading text-[28px] leading-[32px] font-[650] tabular-nums truncate"
        title={formatMetric(value, metric, false)}
      >
        {formatMetric(value, metric)}
      </div>
      <div className="flex items-center gap-[6px] min-h-[20px] text-[12px] text-textItemBlur min-w-0">
        <TileContext metric={metric} value={value} />
      </div>
      {/* the comparison takes the line that tells what the value is */}
      {!!meaning && !!Number(metric.previous?.total) && (
        <div className="text-[12px] text-textItemBlur truncate">{meaning}</div>
      )}
    </>
  );

  return onClick ? (
    <button type="button" onClick={onClick} className={className}>
      {content}
    </button>
  ) : (
    <div className={className}>{content}</div>
  );
};
