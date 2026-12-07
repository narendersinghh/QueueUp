'use client';

import { FC, useCallback, useMemo } from 'react';
import useSWR from 'swr';
import clsx from 'clsx';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import {
  fromUtc,
  newDayjs,
} from '@gitroom/frontend/components/layout/set.timezone';
import { useCalendar } from '@gitroom/frontend/components/launches/calendar.context';

interface ReviewDecisionItem {
  group: string;
  status: 'APPROVED' | 'CHANGES_REQUESTED';
  comment: string | null;
  reviewerName: string | null;
  createdAt: string;
  outdated: boolean;
}

// the decisions of the clients on the posts of the visible range, apart from
// the posts list so its shape stays as it is
export const useReviewDecisions = (startDate: string, endDate: string) => {
  const fetch = useFetch();
  const params = useMemo(
    () =>
      new URLSearchParams({
        startDate: newDayjs(startDate).startOf('day').utc().format(),
        endDate: newDayjs(endDate).endOf('day').utc().format(),
      }).toString(),
    [startDate, endDate]
  );
  const load = useCallback(async (): Promise<ReviewDecisionItem[]> => {
    const response = await fetch(`/review-links/decisions?${params}`);
    return response.ok ? response.json() : [];
  }, [params]);
  return useSWR(`/review-links/decisions?${params}`, load, {
    refreshInterval: 300000,
    refreshWhenHidden: false,
    refreshWhenOffline: false,
  });
};

// approved = green check, changes requested = amber, dashed once the post
// was edited after the decision. The comment is in the tooltip
export const ReviewDecisionBadge: FC<{ group: string; className?: string }> = ({
  group,
  className,
}) => {
  const t = useT();
  const { startDate, endDate, display, listPosts } = useCalendar();
  // the list view shows posts beyond the week of startDate/endDate
  const range = useMemo(() => {
    if (display !== 'list' || !listPosts.length) {
      return { startDate, endDate };
    }
    const dates = listPosts.map((p) => fromUtc(p.publishDate).valueOf());
    return {
      startDate: newDayjs(Math.min(...dates)).format('YYYY-MM-DD'),
      endDate: newDayjs(Math.max(...dates)).format('YYYY-MM-DD'),
    };
  }, [display, listPosts, startDate, endDate]);
  const { data } = useReviewDecisions(range.startDate, range.endDate);
  const decision = useMemo(
    () => (data || []).find((p) => p.group === group),
    [data, group]
  );

  if (!decision) {
    return null;
  }

  const approved = decision.status === 'APPROVED';
  const tooltip = [
    approved
      ? t('review_badge_approved', 'Approved by the client')
      : t('review_badge_changes', 'The client requested changes'),
    [decision.reviewerName, newDayjs(decision.createdAt).format('D MMM, HH:mm')]
      .filter(Boolean)
      .join(' · '),
    decision.comment ? `“${decision.comment}”` : '',
    decision.outdated
      ? t('review_badge_outdated', 'The post was edited after this review')
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  return (
    <div
      data-tooltip-id="tooltip"
      data-tooltip-class-name="!max-w-[320px] break-words"
      data-tooltip-content={tooltip}
      aria-label={tooltip}
      className={clsx(
        'shrink-0 w-[14px] h-[14px] rounded-full border-[1.5px] bg-newBgColorInner flex items-center justify-center',
        approved
          ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400'
          : 'border-amber-500 text-amber-600 dark:text-amber-400',
        decision.outdated && 'border-dashed opacity-70',
        className
      )}
    >
      {approved ? (
        <svg
          width="8"
          height="8"
          viewBox="0 0 12 12"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M2.5 6.2 5 8.5l4.5-5"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ) : (
        <svg
          width="8"
          height="8"
          viewBox="0 0 12 12"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M6 2.5v4M6 9.2v.3"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </svg>
      )}
    </div>
  );
};
