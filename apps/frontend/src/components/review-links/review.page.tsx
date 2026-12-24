'use client';

import {
  FC,
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import useSWR from 'swr';
import clsx from 'clsx';
import { capitalize, groupBy } from 'lodash';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { sanitizePostContent } from '@gitroom/helpers/utils/sanitize.post.content';
import { hasExtension } from '@gitroom/helpers/utils/has.extension';
import { MediaImage } from '@gitroom/react/helpers/media.image';
import { VideoOrImage } from '@gitroom/react/helpers/video.or.image';
import { AgencyBrand } from '@gitroom/frontend/components/ui/agency.brand';
import SafeImage from '@gitroom/react/helpers/safe.image';
import {
  isBrandMark,
  PlatformIcon,
} from '@gitroom/frontend/components/ui/platform.icon.component';

// shared with the comments of the public preview (/p/:id)
export const REVIEWER_NAME_KEY = 'preview-reviewer-name';
const MAX_COMMENT = 2000;
const NOT_FOUND = 'Review link not found';

type DecisionStatus = 'APPROVED' | 'CHANGES_REQUESTED';

interface ReviewDecision {
  status: DecisionStatus;
  comment: string | null;
  reviewerName: string | null;
  createdAt: string;
  outdated: boolean;
}

interface ReviewMedia {
  path: string;
  thumbnail?: string;
  alt?: string;
}

interface ReviewItem {
  channel: {
    name: string;
    picture: string | null;
    identifier: string;
    profile: string | null;
  };
  content: string;
  media: ReviewMedia[];
  thread: { content: string; media: ReviewMedia[] }[];
}

interface ReviewPost {
  group: string;
  publishDate: string;
  state: 'QUEUE' | 'DRAFT';
  decision: ReviewDecision | null;
  items: ReviewItem[];
}

interface ReviewData {
  status: 'active' | 'expired' | 'revoked';
  organizationName: string;
  organizationLogo: string | null;
  customerName: string | null;
  // empty once the link is off
  from: string | null;
  to: string | null;
  expiresAt: string;
  posts: ReviewPost[];
}

const usePublicReview = (token: string) => {
  const fetch = useFetch();
  const load = useCallback(async (): Promise<ReviewData> => {
    const response = await fetch(`/public/review/${token}`);
    if (!response.ok) {
      throw new Error(response.status === 404 ? NOT_FOUND : 'Not loaded');
    }
    return response.json();
  }, [token]);
  return useSWR(`public-review-${token}`, load, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    shouldRetryOnError: false,
  });
};

// in the timezone of the browser of the reviewer
const formatDay = (date: string) =>
  new Date(date).toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
export const formatShortDate = (date: string | null) =>
  new Date(date || '').toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
  });
const formatTime = (date: string) =>
  new Date(date).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
const dayKey = (date: string) => {
  const d = new Date(date);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};
const platformName = (identifier: string) =>
  capitalize(identifier.replace(/[-_]/g, ' '));

export const CheckIcon: FC<{ size?: number }> = ({ size = 16 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="m5 12.5 4.5 4.5L19 7.5"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
export const ChangesIcon: FC<{ size?: number }> = ({ size = 16 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v9a1.5 1.5 0 0 1-1.5 1.5H9l-5 4V5.5Z"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <path
      d="M8.5 9h7M8.5 12h4"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </svg>
);

interface Agency {
  name: string;
  logo: string | null;
}

// With the brand of the agency, null = there is none to show (the link does
// not exist), left out = still loading
export const Header: FC<{
  children?: ReactNode;
  className?: string;
  agency?: Agency | null;
}> = ({ children, className = 'max-w-[880px]', agency }) => {
  const t = useT();
  return (
    <header className="sticky top-0 z-[30] bg-newBgColorInner border-b border-newBorder">
      <div
        className={clsx(
          'mx-auto w-full min-h-[64px] px-[24px] mobile:px-[16px] flex items-center gap-[12px]',
          className
        )}
      >
        {agency && (
          <AgencyBrand
            name={agency.name}
            logo={agency.logo}
            className="text-[17px] mobile:text-[15px]"
          />
        )}
        {agency === null && (
          <div className="flex items-center gap-[10px] shrink-0">
            <SafeImage src={'/queueup.svg'} width={32} height={32} alt="Logo" />
            <span className="font-heading text-[19px] font-[700] mobile:hidden">
              Queue
              <span className="text-brand-blue dark:text-brand-yellow">Up</span>
            </span>
          </div>
        )}
        <span className="h-[24px] px-[10px] rounded-full bg-newBgLineColor text-[12px] font-[600] text-textItemBlur flex items-center whitespace-nowrap">
          {t('review', 'Review')}
        </span>
        <div className="flex-1" />
        {children}
      </div>
    </header>
  );
};

export const StatusScreen: FC<{
  icon: ReactNode;
  title: string;
  description: string;
  children?: ReactNode;
  agency?: Agency;
}> = ({ icon, title, description, children, agency }) => (
  <div className="min-h-screen flex flex-col">
    <Header agency={agency || null} />
    <div className="flex-1 flex items-center justify-center p-[24px] mobile:p-[16px]">
      <div className="w-full max-w-[420px] bg-newBgColorInner border border-newBorder rounded-[12px] shadow-[0_1px_2px_rgba(16,24,40,0.04)] p-[32px] mobile:p-[20px] flex flex-col items-center text-center gap-[8px]">
        <div className="w-[40px] h-[40px] rounded-[10px] bg-newBgLineColor text-textItemBlur flex items-center justify-center mb-[4px]">
          {icon}
        </div>
        <h1 className="font-heading text-[16px] font-[600]">{title}</h1>
        <p className="text-[14px] text-textItemBlur">{description}</p>
        {children}
      </div>
    </div>
  </div>
);

export const LockIcon = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    <rect
      x="4.5"
      y="10.5"
      width="15"
      height="10"
      rx="2.5"
      stroke="currentColor"
      strokeWidth="1.7"
    />
    <path
      d="M8 10.5V8a4 4 0 0 1 8 0v2.5"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
    />
  </svg>
);

const ClockIcon = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.7" />
    <path
      d="M12 7.5V12l3 2"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const isPicture = (path: string) =>
  !hasExtension(path, 'mp4') && !hasExtension(path, 'pdf');

const MediaList: FC<{ media: ReviewMedia[] }> = ({ media }) => {
  if (!media.length) {
    return null;
  }
  // big enough to judge the picture, it opens in full on a click
  const single = media.length === 1;
  return (
    <div
      className={clsx(
        'grid gap-[8px]',
        single ? 'grid-cols-1' : 'grid-cols-3 mobile:grid-cols-2'
      )}
    >
      {media.map((m, index) => (
        <a
          key={m.path + index}
          href={m.path}
          target="_blank"
          rel="noopener noreferrer"
          className={clsx(
            'rounded-[10px] overflow-hidden border border-newBorder bg-newBgLineColor flex items-center justify-center',
            single ? 'h-[400px] mobile:h-[300px]' : 'aspect-square'
          )}
        >
          {m.thumbnail || isPicture(m.path) ? (
            <MediaImage
              src={m.thumbnail || m.path}
              width={single ? 840 : 280}
              alt={m.alt || ''}
              className="w-full h-full object-contain"
            />
          ) : (
            <VideoOrImage
              src={m.path}
              autoplay={false}
              width={single ? 840 : 280}
              videoClassName="object-contain"
            />
          )}
        </a>
      ))}
    </div>
  );
};

const Content: FC<{ html: string; className?: string }> = ({
  html,
  className,
}) => {
  const clean = useMemo(() => sanitizePostContent(html), [html]);
  return (
    <div
      className={clsx('preview whitespace-pre-wrap break-words', className)}
      dangerouslySetInnerHTML={{ __html: clean }}
    />
  );
};

export const ChannelAvatar: FC<{ channel: ReviewItem['channel']; size?: number }> = ({
  channel,
  size = 32,
}) => (
  <div className="relative shrink-0" style={{ width: size, height: size }}>
    <img
      className="w-full h-full rounded-full object-cover bg-newBgLineColor"
      src={channel.picture || '/no-picture.jpg'}
      alt={channel.name}
      // an expired picture url shows the placeholder, not a broken image
      onError={(e) => {
        if (!e.currentTarget.src.endsWith('/no-picture.jpg')) {
          e.currentTarget.src = '/no-picture.jpg';
        }
      }}
    />
    {/* a brand mark is wider than the avatar, the platform is named next to it */}
    {!isBrandMark(channel.identifier) && (
      <PlatformIcon
        identifier={channel.identifier}
        size={14}
        channel={channel.profile || ''}
        className="absolute -end-[3px] -bottom-[3px]"
        iconClassName="w-[14px] h-[14px] rounded-full ring-2 ring-newBgColorInner"
        markClassName="bg-newBgColorInner"
      />
    )}
  </div>
);

export const DecisionChip: FC<{ decision: ReviewDecision }> = ({
  decision,
}) => {
  const t = useT();
  const approved = decision.status === 'APPROVED';
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-[6px] h-[26px] px-[10px] rounded-full text-[12px] font-[600] whitespace-nowrap',
        approved
          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
          : 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
      )}
    >
      {approved ? <CheckIcon size={14} /> : <ChangesIcon size={14} />}
      {approved
        ? t('review_approved', 'Approved')
        : t('review_changes_requested', 'Changes requested')}
    </span>
  );
};

const PostCard: FC<{
  token: string;
  post: ReviewPost;
  reviewerName: string;
  onDecision: (group: string, decision: ReviewDecision) => void;
}> = ({ token, post, reviewerName, onDecision }) => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const [requesting, setRequesting] = useState(false);
  const [comment, setComment] = useState('');
  const [sending, setSending] = useState<DecisionStatus | null>(null);

  // the channels that got the same text share one preview
  const variants = useMemo(
    () =>
      Object.values(
        groupBy(post.items, (item) =>
          JSON.stringify([item.content, item.media, item.thread])
        )
      ),
    [post.items]
  );
  const channels = post.items.map((item) => item.channel);

  const send = useCallback(
    async (status: DecisionStatus) => {
      if (status === 'CHANGES_REQUESTED' && !comment.trim()) {
        return;
      }
      setSending(status);
      try {
        const response = await fetch(
          `/public/review/${token}/${encodeURIComponent(post.group)}`,
          {
            method: 'POST',
            body: JSON.stringify({
              status,
              ...(status === 'CHANGES_REQUESTED'
                ? { comment: comment.trim() }
                : {}),
              ...(reviewerName.trim()
                ? { reviewerName: reviewerName.trim().slice(0, 100) }
                : {}),
            }),
          }
        );
        const result = await response.json().catch(() => ({} as any));
        if (!response.ok) {
          toaster.show(
            (Array.isArray(result.message)
              ? result.message[0]
              : result.message) ||
              t('review_failed', 'Could not save your decision, try again'),
            'warning'
          );
          return;
        }
        onDecision(post.group, result);
        setRequesting(false);
        setComment('');
        toaster.show(
          status === 'APPROVED'
            ? t('review_approved_toast', 'Post approved')
            : t('review_changes_toast', 'Your comment was sent'),
          'success'
        );
      } catch (err) {
        toaster.show(
          t('review_failed', 'Could not save your decision, try again'),
          'warning'
        );
      } finally {
        setSending(null);
      }
    },
    [token, post.group, comment, reviewerName, onDecision]
  );

  const decision = post.decision;
  const approved = decision?.status === 'APPROVED';
  const changes = decision?.status === 'CHANGES_REQUESTED';

  return (
    <article className="bg-newBgColorInner border border-newBorder rounded-[12px] shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden">
      <div className="p-[20px] mobile:p-[16px] flex flex-col gap-[16px]">
        <div className="flex items-start gap-[12px]">
          <div className="flex -space-x-[8px] rtl:space-x-reverse shrink-0">
            {channels.slice(0, 4).map((channel, index) => (
              <div
                key={index}
                className="rounded-full ring-2 ring-newBgColorInner"
              >
                <ChannelAvatar channel={channel} />
              </div>
            ))}
          </div>
          <div className="flex-1 min-w-0 flex flex-col">
            <div className="text-[14px] font-[600] leading-[20px] truncate">
              {channels.map((channel) => channel.name).join(', ')}
            </div>
            <div className="text-[13px] leading-[18px] text-textItemBlur truncate">
              {[
                ...new Set(channels.map((c) => platformName(c.identifier))),
              ].join(' · ')}
            </div>
          </div>
          <div className="flex flex-col items-end gap-[4px] shrink-0">
            <span className="text-[14px] font-[600] tabular-nums">
              {formatTime(post.publishDate)}
            </span>
            {post.state === 'DRAFT' && (
              <span className="h-[18px] px-[6px] rounded-[6px] bg-newBgLineColor text-textItemBlur text-[11px] font-[600] leading-[18px] uppercase tracking-[0.04em]">
                {t('draft', 'Draft')}
              </span>
            )}
          </div>
        </div>

        {variants.map((items, index) => (
          <div
            key={index}
            className={clsx(
              'flex flex-col gap-[12px]',
              variants.length > 1 &&
                'border-t border-newBorder pt-[14px] first:border-t-0 first:pt-0'
            )}
          >
            {variants.length > 1 && (
              <div className="flex items-center gap-[8px] text-[12px] font-[600] text-textItemBlur">
                {items.map((item, i) => (
                  <span key={i} className="inline-flex items-center gap-[6px]">
                    <ChannelAvatar channel={item.channel} size={18} />
                    {item.channel.name}
                  </span>
                ))}
              </div>
            )}
            <Content
              html={items[0].content}
              className="text-[15px] leading-[1.6]"
            />
            <MediaList media={items[0].media} />
            {items[0].thread.length > 0 && (
              <div className="flex flex-col gap-[10px] border-s-2 border-newBorder ps-[14px]">
                <div className="text-[12px] font-[600] uppercase tracking-[0.04em] text-textItemBlur">
                  {t('review_thread', 'Comments and thread')}
                </div>
                {items[0].thread.map((child, i) => (
                  <div key={i} className="flex flex-col gap-[8px]">
                    <Content
                      html={child.content}
                      className="text-[14px] leading-[1.55]"
                    />
                    <MediaList media={child.media} />
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="border-t border-newBorder px-[20px] mobile:px-[16px] py-[14px] flex flex-col gap-[12px]">
        <div className="flex items-center gap-[10px] flex-wrap">
          {decision ? (
            <div className="flex items-center gap-[8px] flex-wrap min-w-0 flex-1">
              <DecisionChip decision={decision} />
              <span className="text-[13px] text-textItemBlur">
                {decision.reviewerName
                  ? t('review_by', 'by {{name}}', {
                      name: decision.reviewerName,
                      interpolation: { escapeValue: false },
                    })
                  : ''}{' '}
                {formatShortDate(decision.createdAt)},{' '}
                {formatTime(decision.createdAt)}
              </span>
              {decision.outdated && (
                <span className="text-[12px] font-[600] text-textItemBlur">
                  · {t('review_outdated', 'Edited since')}
                </span>
              )}
            </div>
          ) : (
            <span className="flex-1 text-[13px] text-textItemBlur">
              {t('review_waiting', 'Waiting for your review')}
            </span>
          )}
          {!requesting && (
            <div className="flex items-center gap-[8px] mobile:w-full">
              <button
                type="button"
                onClick={() => setRequesting(true)}
                disabled={!!sending}
                className={clsx(
                  'h-[36px] px-[12px] rounded-[10px] border text-[13px] font-[600] flex items-center justify-center gap-[6px] disabled:opacity-50 mobile:flex-1',
                  changes
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400'
                    : 'border-btnBorder bg-btnSimple hover:bg-btnHover'
                )}
              >
                <ChangesIcon size={16} />
                {t('ask_for_changes', 'Ask for changes')}
              </button>
              <button
                type="button"
                onClick={() => send('APPROVED')}
                disabled={!!sending || (approved && !decision?.outdated)}
                className={clsx(
                  'h-[36px] px-[14px] rounded-[10px] text-[13px] font-[600] flex items-center justify-center gap-[6px] mobile:flex-1',
                  approved && !decision?.outdated
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 cursor-default'
                    : 'bg-btnPrimary text-white hover:brightness-[1.15] disabled:opacity-50'
                )}
              >
                <CheckIcon size={16} />
                {approved && !decision?.outdated
                  ? t('review_approved', 'Approved')
                  : sending === 'APPROVED'
                  ? t('review_saving', 'Saving...')
                  : t('review_approve', 'Approve')}
              </button>
            </div>
          )}
        </div>
        {changes && !!decision?.comment && !requesting && (
          <p className="text-[13px] leading-[1.5] whitespace-pre-wrap break-words rounded-[10px] bg-newBgColorInner border border-newBorder px-[12px] py-[10px]">
            {decision.comment}
          </p>
        )}
        {requesting && (
          <div className="flex flex-col gap-[8px]">
            <label
              htmlFor={`comment-${post.group}`}
              className="text-[13px] font-[600]"
            >
              {t('review_what_to_change', 'What should we change?')}
            </label>
            <textarea
              id={`comment-${post.group}`}
              autoFocus
              value={comment}
              maxLength={MAX_COMMENT}
              onChange={(e) => setComment(e.target.value)}
              rows={3}
              placeholder={t(
                'review_comment_placeholder',
                'e.g. Use the other photo and mention the offer ends Sunday'
              )}
              className="w-full min-h-[84px] rounded-[10px] border border-btnBorder bg-newBgColorInner px-[12px] py-[10px] text-[14px] text-newTextColor placeholder:text-textItemBlur outline-none resize-y focus:border-btnPrimary focus:ring-[3px] focus:ring-boxFocused"
            />
            <div className="flex items-center gap-[8px] flex-wrap">
              <span className="flex-1 text-[12px] text-textItemBlur tabular-nums">
                {comment.length}/{MAX_COMMENT}
              </span>
              <button
                type="button"
                onClick={() => {
                  setRequesting(false);
                  setComment('');
                }}
                className="h-[36px] px-[12px] rounded-[10px] border border-btnBorder bg-btnSimple hover:bg-btnHover text-[13px] font-[600]"
              >
                {t('cancel', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={() => send('CHANGES_REQUESTED')}
                disabled={!comment.trim() || !!sending}
                className="h-[36px] px-[14px] rounded-[10px] bg-btnPrimary text-white text-[13px] font-[600] hover:brightness-[1.15] disabled:opacity-50"
              >
                {sending === 'CHANGES_REQUESTED'
                  ? t('review_saving', 'Saving...')
                  : t('review_send_changes', 'Send request')}
              </button>
            </div>
          </div>
        )}
      </div>
    </article>
  );
};

export const ReviewPage: FC<{ token: string }> = ({ token }) => {
  const t = useT();
  const { data, error, isLoading, mutate } = usePublicReview(token);
  const [reviewerName, setReviewerName] = useState('');

  // read after mounting: the server has no localStorage
  useEffect(() => {
    setReviewerName(localStorage.getItem(REVIEWER_NAME_KEY) || '');
  }, []);
  const changeName = useCallback((value: string) => {
    setReviewerName(value);
    localStorage.setItem(REVIEWER_NAME_KEY, value.trim());
  }, []);

  const onDecision = useCallback(
    (group: string, decision: ReviewDecision) => {
      mutate(
        (current) =>
          current && {
            ...current,
            posts: current.posts.map((p) =>
              p.group === group ? { ...p, decision } : p
            ),
          },
        { revalidate: false }
      );
    },
    [mutate]
  );

  const days = useMemo(
    () =>
      Object.values(
        groupBy(data?.posts || [], (post) => dayKey(post.publishDate))
      ),
    [data?.posts]
  );

  const counts = useMemo(() => {
    const posts = data?.posts || [];
    const approved = posts.filter(
      (p) => p.decision?.status === 'APPROVED' && !p.decision.outdated
    ).length;
    const changes = posts.filter(
      (p) => p.decision?.status === 'CHANGES_REQUESTED' && !p.decision.outdated
    ).length;
    return { approved, changes, waiting: posts.length - approved - changes };
  }, [data?.posts]);

  const timezone = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch (err) {
      return '';
    }
  }, []);

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col">
        <Header />
        <div className="flex-1 flex items-center justify-center">
          <div className="w-[32px] h-[32px] border-[3px] border-btnPrimary border-t-transparent rounded-full animate-spin" />
        </div>
      </div>
    );
  }

  if (!data && error?.message !== NOT_FOUND) {
    return (
      <StatusScreen
        icon={<ClockIcon />}
        title={t('review_not_loaded', 'The posts could not be loaded')}
        description={t(
          'review_not_loaded_description',
          'Your link is fine. Check your internet connection and try again.'
        )}
      >
        <button
          type="button"
          onClick={() => mutate()}
          className="mt-[12px] h-[40px] px-[18px] rounded-[10px] bg-btnPrimary text-white text-[14px] font-[600] hover:brightness-[1.15]"
        >
          {t('try_again', 'Try again')}
        </button>
      </StatusScreen>
    );
  }

  if (!data) {
    return (
      <StatusScreen
        icon={<LockIcon />}
        title={t('review_not_found', 'Review link not found')}
        description={t(
          'review_not_found_description',
          'Check that you opened the whole link, or ask whoever sent it for a new one.'
        )}
      />
    );
  }

  const values = {
    organization: data.organizationName,
    interpolation: { escapeValue: false },
  };

  const agency = { name: data.organizationName, logo: data.organizationLogo };

  if (data.status !== 'active') {
    return (
      <StatusScreen
        agency={agency}
        icon={data.status === 'revoked' ? <LockIcon /> : <ClockIcon />}
        title={
          data.status === 'revoked'
            ? t('review_revoked', 'This review link was turned off')
            : t('review_expired', 'This review link has expired')
        }
        description={t(
          'review_ask_new_link',
          'Ask {{organization}} for a new link to review the upcoming posts.',
          values
        )}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Header agency={agency}>
        <span className="text-[13px] text-textItemBlur whitespace-nowrap mobile:hidden">
          {t('review_link_expires', 'Link expires {{date}}', {
            date: formatShortDate(data.expiresAt),
            interpolation: { escapeValue: false },
          })}
        </span>
      </Header>

      <main className="mx-auto w-full max-w-[880px] p-[24px] mobile:p-[16px] flex flex-col gap-[24px] mobile:gap-[16px]">
        <section className="flex flex-col gap-[16px]">
          <div className="flex flex-col gap-[4px]">
            <h1 className="font-heading text-[19px] mobile:text-[17px] font-[650] leading-[1.25]">
              {data.customerName
                ? t('review_title_client', 'Posts for {{client}}', {
                    client: data.customerName,
                    interpolation: { escapeValue: false },
                  })
                : t('review_title', 'Upcoming posts')}
            </h1>
            <div className="text-[14px] text-textItemBlur">
              {formatShortDate(data.from)} – {formatShortDate(data.to)}
              {timezone
                ? ` · ${t('review_timezone', 'Times in {{timezone}}', {
                    timezone,
                    interpolation: { escapeValue: false },
                  })}`
                : ''}
            </div>
          </div>

          <div className="flex items-end gap-[16px] flex-wrap bg-newBgColorInner border border-newBorder rounded-[12px] p-[16px]">
            <div className="flex flex-col gap-[6px] flex-1 min-w-[220px] mobile:min-w-0 mobile:basis-full">
              <label htmlFor="reviewer-name" className="text-[13px] font-[600]">
                {t('review_your_name', 'Your name')}{' '}
                <span className="font-[400] text-textItemBlur">
                  ({t('optional', 'optional')})
                </span>
              </label>
              <input
                id="reviewer-name"
                value={reviewerName}
                maxLength={100}
                onChange={(e) => changeName(e.target.value)}
                placeholder={t(
                  'review_name_placeholder',
                  'So the team knows who reviewed'
                )}
                className="h-[40px] rounded-[10px] border border-btnBorder bg-newBgColorInner px-[12px] text-[14px] text-newTextColor placeholder:text-textItemBlur outline-none focus:border-btnPrimary focus:ring-[3px] focus:ring-boxFocused"
              />
            </div>
            <div className="flex items-center gap-[8px] flex-wrap text-[13px]">
              <span className="h-[28px] px-[10px] rounded-full bg-newBgLineColor font-[600] flex items-center gap-[6px] tabular-nums">
                {counts.waiting} {t('review_to_review', 'to review')}
              </span>
              <span className="h-[28px] px-[10px] rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-[600] flex items-center gap-[6px] tabular-nums">
                <CheckIcon size={14} />
                {counts.approved}
              </span>
              <span className="h-[28px] px-[10px] rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-400 font-[600] flex items-center gap-[6px] tabular-nums">
                <ChangesIcon size={14} />
                {counts.changes}
              </span>
            </div>
          </div>
        </section>

        {!days.length && (
          <div className="bg-newBgColorInner border border-newBorder rounded-[12px] p-[32px] flex flex-col items-center text-center gap-[8px]">
            <div className="w-[40px] h-[40px] rounded-[10px] bg-newBgLineColor text-textItemBlur flex items-center justify-center mb-[4px]">
              <CheckIcon size={20} />
            </div>
            <div className="text-[14px] font-[600]">
              {t('review_nothing', 'Nothing to review')}
            </div>
            <div className="text-[13px] text-textItemBlur">
              {t(
                'review_nothing_description',
                'There are no scheduled posts in this period yet.'
              )}
            </div>
          </div>
        )}

        {days.map((posts) => (
          <section
            key={dayKey(posts[0].publishDate)}
            className="flex flex-col gap-[12px]"
          >
            <h2 className="font-heading text-[16px] font-[600] flex items-center gap-[10px]">
              {formatDay(posts[0].publishDate)}
              <span className="h-[20px] min-w-[20px] px-[6px] rounded-full bg-newBgLineColor text-[11px] font-[600] tabular-nums text-textItemBlur flex items-center justify-center">
                {posts.length}
              </span>
            </h2>
            {posts.map((post) => (
              <PostCard
                key={post.group}
                token={token}
                post={post}
                reviewerName={reviewerName}
                onDecision={onDecision}
              />
            ))}
          </section>
        ))}

        <p className="text-[12px] text-textItemBlur text-center pb-[8px]">
          {t(
            'review_footer',
            'Your decisions are sent to {{organization}} right away. Nothing is published from this page.',
            values
          )}
        </p>
      </main>
    </div>
  );
};
