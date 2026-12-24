'use client';

import { FC, useEffect, useMemo, useRef } from 'react';
import DrawChart from 'chart.js/auto';
import dayjs from 'dayjs';
import useCookie from 'react-use-cookie';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import {
  AnalyticsMetric,
  formatMetric,
} from '@gitroom/frontend/components/platform-analytics/analytics.metric';

// The one large chart of the analytics page: the selected metric day by day,
// with its axes, its average and its peak
export const AnalyticsChart: FC<{
  metric: AnalyticsMetric;
  className?: string;
}> = ({ metric, className }) => {
  const t = useT();
  const [mode] = useCookie('mode', 'mix');
  const ref = useRef<HTMLCanvasElement>(null);

  const points = useMemo(
    () =>
      (metric.data || []).map((point) => ({
        date: point.date,
        value: Number(point.total) || 0,
      })),
    [metric]
  );

  const average = useMemo(
    () =>
      points.length
        ? points.reduce((all, point) => all + point.value, 0) / points.length
        : 0,
    [points]
  );

  const peak = useMemo(
    () =>
      points.reduce(
        (best, point) => (!best || point.value > best.value ? point : best),
        undefined as undefined | { date: string; value: number }
      ),
    [points]
  );

  useEffect(() => {
    if (!ref.current) {
      return;
    }

    // the theme tokens of the card the chart sits in (Mix, Light and Dark)
    const style = getComputedStyle(ref.current);
    const token = (name: string, fallback: string) =>
      style.getPropertyValue(name).trim() || fallback;
    const line = token('--new-chart-1', '#257de0');
    const text = token('--new-textItemBlur', '#626879');
    const grid = token('--new-table-border', '#e6e8ee');
    const surface = token('--new-bgColorInner', '#ffffff');
    const title = `rgb(${token('--new-textColor', '22 25 37')
      .split(' ')
      .join(',')})`;

    const chart = new DrawChart(ref.current, {
      type: 'line',
      data: {
        labels: points.map((point) => point.date),
        datasets: [
          {
            label: metric.label,
            data: points.map((point) => point.value),
            borderColor: line,
            borderWidth: 2,
            // a flat tint of the line under it
            backgroundColor: `${line}12`,
            fill: true,
            tension: 0.35,
            pointRadius: 0,
            pointHoverRadius: 5,
            pointHoverBackgroundColor: line,
            pointHoverBorderColor: surface,
            pointHoverBorderWidth: 2,
          },
          {
            label: t('analytics_average', 'Average'),
            data: points.map(() => average),
            borderColor: text,
            borderWidth: 1,
            borderDash: [4, 4],
            pointRadius: 0,
            pointHoverRadius: 0,
            fill: false,
          },
        ],
      },
      options: {
        maintainAspectRatio: false,
        responsive: true,
        animation: false,
        interaction: {
          mode: 'index',
          intersect: false,
        },
        layout: { padding: { top: 4 } },
        scales: {
          x: {
            grid: { display: false },
            border: { display: true, color: grid },
            ticks: {
              color: text,
              font: { size: 12 },
              padding: 8,
              maxTicksLimit: 7,
              maxRotation: 0,
              callback(value) {
                return dayjs(points[Number(value)]?.date).format('MMM D');
              },
            },
          },
          y: {
            beginAtZero: true,
            grid: { color: grid, drawTicks: false },
            border: { display: false, dash: [3, 3] },
            ticks: {
              color: text,
              font: { size: 12 },
              padding: 10,
              maxTicksLimit: 5,
              // counts have no steps between two whole numbers
              ...(metric.average || metric.ratio ? {} : { precision: 0 }),
              callback(value) {
                return formatMetric(Number(value), metric);
              },
            },
          },
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: surface,
            titleColor: title,
            bodyColor: text,
            borderColor: grid,
            borderWidth: 1,
            padding: 10,
            cornerRadius: 10,
            titleFont: { weight: 600 },
            displayColors: false,
            callbacks: {
              title(items) {
                return dayjs(points[items[0]?.dataIndex]?.date).format(
                  'ddd, MMM D, YYYY'
                );
              },
              label(item) {
                return `${item.dataset.label}: ${formatMetric(
                  Number(item.raw),
                  metric,
                  false
                )}`;
              },
            },
          },
        },
      },
    });

    return () => chart.destroy();
  }, [points, average, metric, mode]);

  return (
    <div className="flex flex-col gap-[16px]">
      <div className="flex items-center justify-between gap-[12px] text-[13px] flex-wrap">
        <div className="flex items-center gap-[16px] min-w-0">
          <div className="font-[600] text-[14px] truncate">{metric.label}</div>
          <div className="flex items-center gap-[12px] text-[12px] text-textItemBlur mobile:hidden">
            <span className="flex items-center gap-[6px]">
              <span className="w-[10px] h-[2px] rounded-full bg-newChart1" />
              {metric.label}
            </span>
            <span className="flex items-center gap-[6px]">
              <span className="w-[10px] border-t border-dashed border-textItemBlur" />
              {t('analytics_average', 'Average')}
            </span>
          </div>
        </div>
        {peak && (
          <div className="text-textItemBlur">
            {t('analytics_peak', 'Peak {{value}} on {{date}}', {
              value: formatMetric(peak.value, metric),
              date: dayjs(peak.date).format('MMM D'),
            })}
          </div>
        )}
      </div>
      <div className={className || 'h-[320px] mobile:h-[220px]'}>
        <canvas ref={ref} />
      </div>
    </div>
  );
};
