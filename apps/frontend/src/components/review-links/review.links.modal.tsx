'use client';

import React, { FC, useCallback, useMemo, useState } from 'react';
import useSWR from 'swr';
import copy from 'copy-to-clipboard';
import clsx from 'clsx';
import { newDayjs } from '@gitroom/frontend/components/layout/set.timezone';
import { uniqBy } from 'lodash';
import {
  areYouSure,
  useModals,
} from '@gitroom/frontend/components/layout/new-modal';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useVariables } from '@gitroom/react/helpers/variable.context';
import { Button } from '@gitroom/react/form/button';
import { ListSkeleton } from '@gitroom/frontend/components/logs/logs.ui';
import { useCalendar } from '@gitroom/frontend/components/launches/calendar.context';
import { clientColor } from '@gitroom/frontend/components/launches/select.customer';

interface ReviewLink {
  id: string;
  token: string;
  from: string;
  to: string;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
  status: 'active' | 'expired' | 'revoked';
  decisions: number;
  customer: { id: string; name: string } | null;
}

const expiryOptions = [3, 7, 14, 30];

export const useReviewLinks = () => {
  const fetch = useFetch();
  const load = useCallback(async (): Promise<ReviewLink[]> => {
    const response = await fetch('/review-links');
    if (!response.ok) {
      throw new Error('Could not load the review links');
    }
    return response.json();
  }, []);
  return useSWR('/review-links', load, {
    revalidateOnFocus: false,
  });
};

const fieldClassName =
  'h-[40px] w-full rounded-[10px] border border-newBorder bg-newBgColorInner px-[12px] text-[14px] text-newTextColor outline-none focus:border-btnPrimary focus:ring-[3px] focus:ring-boxFocused';

const iconButtonClassName =
  'w-[32px] h-[32px] rounded-[8px] flex items-center justify-center text-textItemBlur hover:text-newTextColor hover:bg-boxHover';

const shortDate = (date: string) =>
  new Date(date).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
  });

const CopyIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    <rect
      x="8.5"
      y="8.5"
      width="11"
      height="11"
      rx="2.5"
      stroke="currentColor"
      strokeWidth="1.7"
    />
    <path
      d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"
      stroke="currentColor"
      strokeWidth="1.7"
    />
  </svg>
);

const RevokeIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.7" />
    <path
      d="m6 6 12 12"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
    />
  </svg>
);

export const ShareIcon: FC<{ size?: number }> = ({ size = 18 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M12 15V4m0 0L8 8m4-4 4 4"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M7 11H6a2 2 0 0 0-2 2v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5a2 2 0 0 0-2-2h-1"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </svg>
);

const ALL_CHANNELS = 'all';

export const ReviewLinksModal: FC<{
  customers: { id: string; name: string }[];
  customerId?: string;
}> = ({ customers, customerId: defaultCustomer }) => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const { frontEndUrl } = useVariables();
  const { data: links, error, mutate } = useReviewLinks();
  // with clients, a link for every channel must be picked on purpose: it shows
  // the posts of all clients
  const [customerId, setCustomerId] = useState(
    defaultCustomer || (customers.length ? '' : ALL_CHANNELS)
  );
  const [from, setFrom] = useState(newDayjs().format('YYYY-MM-DD'));
  const [to, setTo] = useState(
    newDayjs().add(14, 'day').format('YYYY-MM-DD')
  );
  const [expiresInDays, setExpiresInDays] = useState(14);
  const [loading, setLoading] = useState(false);
  const [created, setCreated] = useState<string | null>(null);

  const linkUrl = useCallback(
    (token: string) =>
      `${frontEndUrl || window.location.origin}/review/${token}`,
    [frontEndUrl]
  );

  const copyLink = useCallback(
    (token: string) => () => {
      copy(linkUrl(token));
      toaster.show(t('review_link_copied', 'Review link copied'), 'success');
    },
    [linkUrl]
  );

  const createLink = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/review-links', {
        method: 'POST',
        body: JSON.stringify({
          ...(customerId && customerId !== ALL_CHANNELS ? { customerId } : {}),
          // the days are in the timezone of the user, not of the browser
          from: newDayjs(`${from}T00:00:00`).toISOString(),
          to: newDayjs(`${to}T23:59:59`).toISOString(),
          expiresInDays,
        }),
      });
      const result = await response.json().catch(() => ({} as any));
      if (!response.ok || !result.token) {
        toaster.show(
          (Array.isArray(result.message)
            ? result.message[0]
            : result.message) ||
            t('review_link_failed', 'Could not create the review link'),
          'warning'
        );
        return;
      }
      setCreated(result.token);
      copy(linkUrl(result.token));
      toaster.show(
        t('review_link_created', 'Review link created and copied'),
        'success'
      );
      mutate();
    } catch (err) {
      toaster.show(
        t('review_link_failed', 'Could not create the review link'),
        'warning'
      );
    } finally {
      setLoading(false);
    }
  }, [customerId, from, to, expiresInDays, linkUrl]);

  const revoke = useCallback(
    (link: ReviewLink) => async () => {
      if (
        !(await areYouSure({
          title: t('review_link_revoke_title', 'Turn off this review link?'),
          description: t(
            'review_link_revoke_description',
            'The client will no longer be able to open it. Their decisions stay on the calendar.'
          ),
          approveLabel: t('review_link_revoke', 'Turn off'),
          destructive: true,
        }))
      ) {
        return;
      }
      const response = await fetch(`/review-links/${link.id}`, {
        method: 'DELETE',
      }).catch((): null => null);
      if (!response?.ok) {
        toaster.show(
          t(
            'review_link_not_revoked',
            'The link is still on: it could not be turned off. Try again.'
          ),
          'warning'
        );
        return;
      }
      if (created === link.token) {
        setCreated(null);
      }
      mutate();
    },
    [created]
  );

  const statusLabel = (link: ReviewLink) =>
    link.status === 'revoked'
      ? t('review_link_revoked', 'Turned off')
      : link.status === 'expired'
      ? t('review_link_expired', 'Expired')
      : t('review_link_expires_on', 'Expires {{date}}', {
          date: shortDate(link.expiresAt),
          interpolation: { escapeValue: false },
        });

  return (
    <div className="flex flex-col gap-[24px] text-newTextColor">
      <div className="text-[13px] text-textItemBlur">
        {t(
          'review_link_description',
          'Your client opens the link without an account, sees the upcoming posts and approves them or asks for changes. Their answers show on the calendar; publishing never waits for them.'
        )}
      </div>

      <section className="flex flex-col gap-[14px]">
        <div className="grid grid-cols-2 mobile:grid-cols-1 gap-[12px]">
          <div className="flex flex-col gap-[6px] col-span-2 mobile:col-span-1">
            <label
              htmlFor="review-link-customer"
              className="text-[13px] font-[600]"
            >
              {t('review_link_client', 'Client')}
            </label>
            <select
              id="review-link-customer"
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className={`${fieldClassName} !border-btnBorder focus:!border-btnPrimary`}
            >
              {!!customers.length && (
                <option value="" disabled>
                  {t('review_link_choose_client', 'Choose a client')}
                </option>
              )}
              <option value={ALL_CHANNELS}>
                {customers.length
                  ? t(
                      'review_link_all_clients',
                      'All channels of every client'
                    )
                  : t('review_link_all_channels', 'All channels')}
              </option>
              {customers.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-[6px]">
            <label
              htmlFor="review-link-from"
              className="text-[13px] font-[600]"
            >
              {t('review_link_from', 'Posts from')}
            </label>
            <input
              id="review-link-from"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className={fieldClassName}
            />
          </div>
          <div className="flex flex-col gap-[6px]">
            <label htmlFor="review-link-to" className="text-[13px] font-[600]">
              {t('review_link_to', 'Until')}
            </label>
            <input
              id="review-link-to"
              type="date"
              value={to}
              min={from}
              onChange={(e) => setTo(e.target.value)}
              className={fieldClassName}
            />
          </div>
          <div className="flex flex-col gap-[6px] col-span-2 mobile:col-span-1">
            <label
              htmlFor="review-link-expiry"
              className="text-[13px] font-[600]"
            >
              {t('review_link_expiry', 'Link expires after')}
            </label>
            <select
              id="review-link-expiry"
              value={expiresInDays}
              onChange={(e) => setExpiresInDays(+e.target.value)}
              className={`${fieldClassName} !border-btnBorder focus:!border-btnPrimary`}
            >
              {expiryOptions.map((days) => (
                <option key={days} value={days}>
                  {t('invite_client_days', '{{days}} days', { days })}
                </option>
              ))}
            </select>
          </div>
        </div>
        {created && (
          <div className="flex gap-[8px]">
            <input
              readOnly
              aria-label={t('review_link', 'Review link')}
              value={linkUrl(created)}
              onFocus={(e) => e.target.select()}
              className={clsx(fieldClassName, 'min-w-0 bg-newBgLineColor')}
            />
            <Button secondary onClick={copyLink(created)} className="shrink-0">
              {t('copy', 'Copy')}
            </Button>
          </div>
        )}
        <Button onClick={createLink} loading={loading} disabled={!from || !to || !customerId}>
          {t('review_link_create', 'Create review link')}
        </Button>
      </section>

      <section className="flex flex-col gap-[8px]">
        <h3 className="font-heading text-[14px] font-[600]">
          {t('review_link_list', 'Review links')}
        </h3>
        {!links && !error ? (
          <ListSkeleton rows={1} />
        ) : !links ? (
          <div className="text-[13px] text-textItemBlur border border-dashed border-newBorder rounded-[10px] px-[14px] py-[16px] text-center">
            {t(
              'review_link_list_failed',
              'Could not load the review links'
            )}
          </div>
        ) : !links.length ? (
          <div className="text-[13px] text-textItemBlur border border-dashed border-newBorder rounded-[10px] px-[14px] py-[16px] text-center">
            {t('review_link_none', 'No review links yet')}
          </div>
        ) : (
          <div className="border border-newTableBorder rounded-[12px] overflow-hidden max-h-[320px] overflow-y-auto">
            {links.map((link) => (
              <div
                key={link.id}
                className={clsx(
                  'flex items-center gap-[12px] px-[12px] min-h-[52px] py-[8px] border-b border-newTableBorder last:border-b-0 hover:bg-boxHover',
                  link.status !== 'active' && 'text-textItemBlur'
                )}
              >
                <span
                  className={clsx(
                    'w-[10px] h-[10px] rounded-full shrink-0',
                    !link.customer && 'border border-textItemBlur'
                  )}
                  style={{ backgroundColor: clientColor(link.customer?.id) }}
                />
                <div className="flex-1 min-w-0 flex flex-col">
                  <div className="text-[14px] font-[600] truncate">
                    {link.customer?.name ||
                      t('review_link_all_channels', 'All channels')}
                  </div>
                  {/* phones wrap it, the expiry is at its end */}
                  <div className="text-[12px] text-textItemBlur truncate mobile:whitespace-normal">
                    {shortDate(link.from)} – {shortDate(link.to)} ·{' '}
                    {t('review_link_created_on', 'Created {{date}}', {
                      date: shortDate(link.createdAt),
                      interpolation: { escapeValue: false },
                    })}{' '}
                    · {statusLabel(link)}
                  </div>
                </div>
                <span
                  className="h-[22px] min-w-[22px] px-[7px] rounded-full bg-newBgLineColor text-[12px] font-[600] tabular-nums flex items-center justify-center gap-[4px] shrink-0"
                  data-tooltip-id="tooltip"
                  data-tooltip-content={t('review_link_decisions', 'Decisions')}
                >
                  {link.decisions}
                </span>
                {link.status === 'active' && (
                  <div className="flex items-center gap-[2px] shrink-0">
                    <button
                      type="button"
                      onClick={copyLink(link.token)}
                      className={iconButtonClassName}
                      aria-label={t('copy', 'Copy')}
                      data-tooltip-id="tooltip"
                      data-tooltip-content={t('review_link_copy', 'Copy link')}
                    >
                      <CopyIcon />
                    </button>
                    <button
                      type="button"
                      onClick={revoke(link)}
                      className={clsx(
                        iconButtonClassName,
                        'hover:!text-red-500'
                      )}
                      aria-label={t('review_link_revoke', 'Turn off')}
                      data-tooltip-id="tooltip"
                      data-tooltip-content={t('review_link_revoke', 'Turn off')}
                    >
                      <RevokeIcon />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

// opens the review links of the calendar, with the client of the calendar
// filter (or of the folder it was opened from) selected
export const useShareForReview = () => {
  const modals = useModals();
  const t = useT();
  const calendar = useCalendar();
  const customers = useMemo(
    () =>
      uniqBy(
        calendar.integrations
          .map((p) => p.customer)
          .filter(
            (c): c is { id: string; name: string } => !!c?.id && !!c?.name
          ),
        (c) => c.id
      ).sort((a, b) => a.name.localeCompare(b.name)),
    [calendar.integrations]
  );
  return useCallback(
    (customerId?: string) => {
      modals.openModal({
        title: t('share_for_review', 'Share for review'),
        withCloseButton: true,
        size: 560,
        children: (
          <ReviewLinksModal
            customers={customers}
            customerId={customerId ?? calendar.customer ?? ''}
          />
        ),
      });
    },
    [modals, customers, calendar.customer]
  );
};
