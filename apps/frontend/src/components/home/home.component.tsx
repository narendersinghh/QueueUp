'use client';

import { FC, ReactNode, useCallback, useMemo } from 'react';
import useSWR from 'swr';
import clsx from 'clsx';
import { orderBy, uniq } from 'lodash';
import dayjs from 'dayjs';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { expandPosts } from '@gitroom/helpers/utils/posts.list.minify';
import { stripHtmlValidation } from '@gitroom/helpers/utils/strip.html.validation';
import { hasExtension } from '@gitroom/helpers/utils/has.extension';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { MediaImage } from '@gitroom/react/helpers/media.image';
import ImageWithFallback from '@gitroom/react/helpers/image.with.fallback';
import { useReconnectChannel } from '@gitroom/frontend/components/layout/use.reconnect.channel';
import { useNewContent } from '@gitroom/frontend/components/creatives/new.content';
import { useGreeting } from '@gitroom/frontend/components/layout/use.greeting';
import {
  fromUtc,
  newDayjs,
} from '@gitroom/frontend/components/layout/set.timezone';
import { isUSCitizen } from '@gitroom/frontend/components/launches/helpers/isuscitizen.utils';
import { useIntegrationList } from '@gitroom/frontend/components/launches/helpers/use.integration.list';
import { useFailedPosts } from '@gitroom/frontend/components/launches/helpers/use.failed.posts';
import { useCalendarCommand } from '@gitroom/frontend/components/launches/helpers/use.calendar.command';
import { clientColor } from '@gitroom/frontend/components/launches/select.customer';
import { Integrations } from '@gitroom/frontend/components/launches/calendar.context';
import { PlatformIcon } from '@gitroom/frontend/components/ui/platform.icon.component';
import {
  ListSkeleton,
  LoadFailed,
} from '@gitroom/frontend/components/logs/logs.ui';

interface HomePost {
  id: string;
  content: string;
  state: string;
  intervalInDays?: number;
  publishDate: string;
  thumbnail?: string;
  integration: {
    id: string;
    name: string;
    picture?: string;
    providerIdentifier: string;
  };
}

const DAYS = 7;
const SHOWN = 6;
const BROKEN_SHOWN = 3;

// The posts that still go out in the next 7 days, a repeating post on each of
// its days
const useUpcomingPosts = () => {
  const fetch = useFetch();
  const load = useCallback(
    async (path: string) => {
      const response = await fetch(path);
      if (!response.ok) {
        throw new Error('Could not load the posts');
      }
      const { posts } = expandPosts(await response.json());
      return orderBy(
        (posts as HomePost[]).filter(
          (p) =>
            (p.state === 'QUEUE' ||
              (p.intervalInDays && p.state === 'PUBLISHED')) &&
            dayjs.utc(p.publishDate).isAfter(dayjs())
        ),
        (p) => dayjs.utc(p.publishDate).valueOf()
      );
    },
    [fetch]
  );
  const today = newDayjs().startOf('day');
  return useSWR(
    `/posts?${new URLSearchParams({
      startDate: today.utc().format(),
      endDate: today
        .add(DAYS - 1, 'day')
        .endOf('day')
        .utc()
        .format(),
    })}`,
    load
  );
};

const useCreativesToReview = () => {
  const fetch = useFetch();
  const load = useCallback(
    async (path: string) => {
      const { counts } = await (await fetch(path)).json();
      return {
        review: counts?.IN_REVIEW || 0,
        approved: counts?.APPROVED || 0,
      };
    },
    [fetch]
  );
  return useSWR('/creatives?page=0', load);
};

const icon = (path: ReactNode, size = 20) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {path}
  </svg>
);

const Action: FC<{
  title: string;
  description: string;
  icon: ReactNode;
  primary?: boolean;
  count?: number;
  href?: string;
  onClick?: () => void;
}> = ({ title, description, icon, primary, count, href, onClick }) => {
  const className = clsx(
    'relative flex flex-col gap-[14px] mobile:flex-row mobile:items-center p-[18px] mobile:p-[14px] rounded-[14px] border text-start transition-[background-color,filter,border-color] outline-none focus-visible:ring-[3px] focus-visible:ring-boxFocused',
    primary
      ? 'bg-btnPrimary border-transparent text-white hover:brightness-[1.15]'
      : 'bg-newBgColorInner border-btnBorder text-newTextColor hover:bg-boxHover'
  );
  const content = (
    <>
      <span
        className={clsx(
          'w-[40px] h-[40px] shrink-0 rounded-[11px] flex items-center justify-center',
          primary ? 'bg-white/15' : 'bg-boxFocused text-newTableTextFocused'
        )}
      >
        {icon}
      </span>
      <span className="flex flex-col gap-[3px] min-w-0">
        <span className="font-heading text-[16px] leading-[20px] font-[600]">
          {title}
        </span>
        <span
          className={clsx(
            'text-[13px] leading-[18px]',
            primary ? 'text-white/80' : 'text-textItemBlur'
          )}
        >
          {description}
        </span>
      </span>
      {!!count && (
        <span className="absolute top-[18px] end-[18px] min-w-[24px] h-[24px] px-[7px] rounded-full bg-brand-yellow text-black text-[13px] font-[700] tabular-nums flex items-center justify-center">
          {count}
        </span>
      )}
    </>
  );
  return href ? (
    <Link href={href} className={className}>
      {content}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={className}>
      {content}
    </button>
  );
};

const Panel: FC<{ title: string; action?: ReactNode; children: ReactNode }> = ({
  title,
  action,
  children,
}) => (
  <section className="rounded-[14px] border border-newBorder bg-newBgColorInner overflow-hidden">
    <div className="h-[52px] px-[18px] flex items-center justify-between gap-[12px]">
      <h2 className="font-heading text-[16px] font-[600] text-newTextColor">
        {title}
      </h2>
      {action}
    </div>
    {children}
  </section>
);

const link =
  'text-[13px] font-[600] text-newTableTextFocused hover:underline whitespace-nowrap';

// What a new workspace does first
const FirstSteps: FC<{ addChannel: () => void }> = ({ addChannel }) => {
  const t = useT();
  const steps = [
    {
      title: t('home_step_connect', 'Connect a channel'),
      description: t(
        'home_step_connect_hint',
        'Sign in to Facebook, Instagram, LinkedIn or any other network.'
      ),
    },
    {
      title: t('home_step_write', 'Write your first post'),
      description: t(
        'home_step_write_hint',
        'Add text and images, and pick the channels it goes to.'
      ),
    },
    {
      title: t('home_step_schedule', 'Choose when it goes out'),
      description: t(
        'home_step_schedule_hint',
        'QueueUp posts it for you. The calendar shows everything planned.'
      ),
    },
  ];
  return (
    <Panel title={t('home_get_started', 'Get started in 3 steps')}>
      <ol className="px-[18px] pb-[18px] flex flex-col gap-[16px]">
        {steps.map((step, index) => (
          <li key={step.title} className="flex gap-[14px]">
            <span
              className={clsx(
                'w-[28px] h-[28px] shrink-0 rounded-full flex items-center justify-center text-[13px] font-[700]',
                index === 0
                  ? 'bg-btnPrimary text-white'
                  : 'bg-newBgLineColor text-textItemBlur'
              )}
            >
              {index + 1}
            </span>
            <span className="flex flex-col gap-[2px]">
              <span className="text-[14px] leading-[28px] font-[600] text-newTextColor">
                {step.title}
              </span>
              <span className="text-[13px] text-textItemBlur">
                {step.description}
              </span>
              {index === 0 && (
                <button
                  type="button"
                  onClick={addChannel}
                  className="mt-[10px] self-start h-[40px] px-[18px] rounded-[10px] bg-btnPrimary text-white text-[14px] font-[600] hover:brightness-[1.15]"
                >
                  {t('add_channel', 'Add channel')}
                </button>
              )}
            </span>
          </li>
        ))}
      </ol>
    </Panel>
  );
};

const dayLink = (date: dayjs.Dayjs) => {
  const day = date.format('YYYY-MM-DD');
  return `/launches?display=day&startDate=${day}&endDate=${day}`;
};

// The next 7 days with how many posts go out on each
const WeekStrip: FC<{ posts: HomePost[] }> = ({ posts }) => {
  const t = useT();
  const today = newDayjs().startOf('day');
  const perDay = posts.reduce<Record<string, number>>((all, post) => {
    const day = fromUtc(post.publishDate).format('YYYY-MM-DD');
    all[day] = (all[day] || 0) + 1;
    return all;
  }, {});
  return (
    <div className="grid grid-cols-7 gap-[6px] mobile:gap-[4px] px-[18px] mobile:px-[12px] pb-[14px]">
      {Array.from({ length: DAYS }).map((_, index) => {
        const day = today.add(index, 'day');
        const total = perDay[day.format('YYYY-MM-DD')] || 0;
        return (
          <Link
            key={index}
            href={dayLink(day)}
            aria-label={`${day.format('dddd D MMMM')}: ${total} ${t(
              'posts_lower',
              'posts'
            )}`}
            className={clsx(
              'flex flex-col items-center gap-[2px] py-[10px] rounded-[10px] transition-colors',
              total ? 'bg-boxFocused hover:brightness-95' : 'hover:bg-boxHover'
            )}
          >
            <span className="text-[12px] font-[500] text-textItemBlur">
              {index === 0 ? t('today', 'Today') : day.format('ddd')}
            </span>
            <span className="font-heading text-[18px] leading-[24px] font-[600] tabular-nums text-newTextColor">
              {day.date()}
            </span>
            <span
              className={clsx(
                'text-[12px] font-[600] tabular-nums whitespace-nowrap',
                total ? 'text-newTableTextFocused' : 'text-textItemBlur/50'
              )}
            >
              {total || '–'}
              {!!total && (
                <span className="mobile:hidden">
                  {' '}
                  {total === 1
                    ? t('post_lower', 'post')
                    : t('posts_lower', 'posts')}
                </span>
              )}
            </span>
          </Link>
        );
      })}
    </div>
  );
};

const PostRow: FC<{ post: HomePost; channels: Integrations[] }> = ({
  post,
  channels,
}) => {
  const t = useT();
  const date = fromUtc(post.publishDate);
  const today = newDayjs();
  const client = channels.find((p) => p.id === post.integration?.id)?.customer;
  const day = date.isSame(today, 'day')
    ? t('today', 'Today')
    : date.isSame(today.add(1, 'day'), 'day')
    ? t('tomorrow', 'Tomorrow')
    : date.format('ddd D MMM');
  return (
    <Link
      href={dayLink(date)}
      className="flex items-center gap-[14px] px-[18px] py-[12px] border-t border-newTableBorder hover:bg-boxHover transition-colors"
    >
      <span className="w-[84px] shrink-0 flex flex-col">
        <span className="text-[13px] font-[600] text-newTextColor">{day}</span>
        <span className="text-[12px] tabular-nums text-textItemBlur">
          {date.format(isUSCitizen() ? 'h:mm A' : 'HH:mm')}
        </span>
      </span>
      <span className="relative shrink-0">
        <ImageWithFallback
          fallbackSrc="/no-picture.jpg"
          src={post.integration?.picture || '/no-picture.jpg'}
          className="rounded-full object-cover min-w-[34px] min-h-[34px]"
          alt=""
          width={34}
          height={34}
        />
        <PlatformIcon
          identifier={post.integration?.providerIdentifier}
          size={15}
          className="absolute z-10 -bottom-[3px] -end-[4px]"
          iconClassName="rounded-full ring-2 ring-newBgColorInner"
          markClassName="bg-newBgColorInner"
        />
      </span>
      <span className="flex-1 min-w-0 flex flex-col gap-[1px]">
        <span className="truncate text-[14px] text-newTextColor">
          {stripHtmlValidation(
            'none',
            post.content || '',
            false,
            true,
            false
          ) || t('no_content', 'no content')}
        </span>
        <span className="flex items-center gap-[6px] text-[12px] text-textItemBlur min-w-0">
          {!!client && (
            <span
              className="w-[8px] h-[8px] shrink-0 rounded-full"
              style={{ backgroundColor: clientColor(client.id) }}
            />
          )}
          <span className="truncate">
            {[client?.name, post.integration?.name].filter(Boolean).join(' · ')}
          </span>
        </span>
      </span>
      {!!post.thumbnail &&
        !hasExtension(post.thumbnail, 'mp4') &&
        !hasExtension(post.thumbnail, 'pdf') && (
          <MediaImage
            src={post.thumbnail}
            width={40}
            className="w-[40px] h-[40px] shrink-0 rounded-[8px] object-cover bg-newBgLineColor"
          />
        )}
    </Link>
  );
};

// Something that needs a person, with the button that fixes it
const Attention: FC<{
  tone: 'red' | 'yellow' | 'blue';
  title: string;
  description: string;
  action: string;
  onClick: () => void;
}> = ({ tone, title, description, action, onClick }) => (
  <div className="flex items-center gap-[12px] px-[18px] py-[12px] mobile:px-[14px] border-t border-newTableBorder">
    <span
      className={clsx(
        'w-[10px] h-[10px] shrink-0 rounded-full',
        tone === 'red'
          ? 'bg-red-500'
          : tone === 'yellow'
          ? 'bg-amber-500'
          : 'bg-btnPrimary'
      )}
    />
    <span className="flex-1 min-w-0 flex flex-col gap-[1px]">
      <span className="text-[14px] font-[600] text-newTextColor">{title}</span>
      <span className="text-[13px] text-textItemBlur">{description}</span>
    </span>
    <button
      type="button"
      onClick={onClick}
      aria-label={`${action}: ${title}`}
      className="h-[36px] mobile:h-[44px] px-[14px] shrink-0 rounded-[10px] border border-btnBorder bg-btnSimple text-btnText text-[13px] font-[600] whitespace-nowrap hover:bg-boxHover transition-colors"
    >
      {action}
    </button>
  </div>
);

export const HomeComponent: FC = () => {
  const t = useT();
  const greeting = useGreeting();
  const router = useRouter();
  const command = useCalendarCommand();
  const reconnect = useReconnectChannel();
  const newContent = useNewContent();
  const { data: integrations, isLoading, error } = useIntegrationList();
  const {
    data: scheduled,
    error: scheduledError,
    mutate: reloadScheduled,
  } = useUpcomingPosts();
  const {
    data: failed,
    error: failedError,
    mutate: reloadFailed,
  } = useFailedPosts();
  const {
    data: creatives,
    error: creativesError,
    mutate: reloadCreatives,
  } = useCreativesToReview();
  const channels = (integrations || []) as Integrations[];

  const broken = useMemo(
    () => channels.filter((p) => p.refreshNeeded && !p.disabled),
    [channels]
  );
  const posts = scheduled || [];
  const failedLately = failed || [];
  // the clients the failed posts were for
  const failedFor = uniq(
    failedLately
      .map(
        (post) =>
          channels.find((p) => p.id === post.integration?.id)?.customer?.name
      )
      .filter(Boolean)
  );
  const attention =
    failedLately.length + broken.length + (creatives?.approved || 0) > 0;
  // nothing is said to be good before it is known
  const checked = !isLoading && !error && !!failed && !!creatives;
  const addChannel = () => command('add-channel', {});
  const isNew = !isLoading && !error && !!integrations && !channels.length;

  return (
    <div className="flex-1 min-w-0 bg-newBgColor text-newTextColor">
      <div className="mx-auto w-full max-w-[1160px] px-[28px] py-[28px] mobile:px-[16px] mobile:py-[20px] flex flex-col gap-[20px]">
        <div className="flex flex-col gap-[2px]">
          <div className="font-heading text-[26px] mobile:text-[22px] leading-[32px] font-[600]">
            {greeting}
          </div>
          <div className="text-[14px] text-textItemBlur">
            {newDayjs().format('dddd, D MMMM')}
          </div>
        </div>
        {isNew ? (
          <FirstSteps addChannel={addChannel} />
        ) : (
          <>
            {attention ? (
              <Panel title={t('needs_attention', 'Needs your attention')}>
                {!!failedLately.length && (
                  <Attention
                    tone="red"
                    title={
                      failedLately.length === 1
                        ? t('one_post_failed', '1 post was not published')
                        : t(
                            'count_posts_failed',
                            '{{count}} posts were not published',
                            { count: failedLately.length }
                          )
                    }
                    description={
                      failedFor.join(', ') ||
                      t('see_why', 'See why and try again')
                    }
                    action={t('see_why_short', 'See why')}
                    onClick={() =>
                      command('status', { state: 'failed', list: true })
                    }
                  />
                )}
                {broken.slice(0, BROKEN_SHOWN).map((channel) => (
                  <Attention
                    key={channel.id}
                    tone="yellow"
                    title={[channel.customer?.name, channel.name]
                      .filter(Boolean)
                      .join(' · ')}
                    description={t(
                      'reconnect_hint',
                      'Its login ended, posts can’t go out'
                    )}
                    action={t('reconnect', 'Reconnect')}
                    onClick={() => reconnect(channel)}
                  />
                ))}
                {broken.length > BROKEN_SHOWN && (
                  <Attention
                    tone="yellow"
                    title={t(
                      'count_more_to_reconnect',
                      '{{count}} more channels need a new login',
                      { count: broken.length - BROKEN_SHOWN }
                    )}
                    description={t(
                      'more_to_reconnect_hint',
                      'They are marked in the calendar'
                    )}
                    action={t('open_calendar', 'Open calendar')}
                    onClick={() => router.push('/launches')}
                  />
                )}
                {!!creatives?.approved && (
                  <Attention
                    tone="blue"
                    title={
                      creatives.approved === 1
                        ? t('one_creative_ready', '1 creative is approved')
                        : t(
                            'count_creatives_ready',
                            '{{count}} creatives are approved',
                            { count: creatives.approved }
                          )
                    }
                    description={t('ready_to_schedule', 'Ready to schedule')}
                    action={t('schedule', 'Schedule')}
                    onClick={() => router.push('/creatives')}
                  />
                )}
              </Panel>
            ) : checked ? (
              <div className="flex items-center gap-[10px] text-[14px] text-textItemBlur">
                <span className="w-[24px] h-[24px] shrink-0 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  {icon(<path d="m5 12.5 4.5 4.5L19 7.5" />, 14)}
                </span>
                {t('all_good', 'All good. Nothing needs you right now.')}
              </div>
            ) : failedError || creativesError ? (
              <LoadFailed
                title={t(
                  'could_not_load_attention',
                  'Could not check if something needs you'
                )}
                onRetry={() => {
                  reloadFailed();
                  reloadCreatives();
                }}
              />
            ) : (
              <div className="h-[24px] w-[260px] rounded-[8px] bg-newBgLineColor animate-pulse" />
            )}
            <div className="grid grid-cols-4 tablet:grid-cols-2 mobile:!grid-cols-1 gap-[12px]">
              <Action
                primary={true}
                title={t('create_a_post', 'Create a post')}
                description={t(
                  'create_a_post_hint',
                  'Write it, choose channels, schedule'
                )}
                icon={icon(<path d="M12 5v14M5 12h14" />)}
                onClick={() => command('create-post', {})}
              />
              <Action
                title={t('review_creatives', 'Review creatives')}
                description={
                  creatives?.review
                    ? t('review_creatives_waiting', 'Waiting for your approval')
                    : t(
                        'review_creatives_none',
                        'Designs from your team show up here'
                      )
                }
                count={creatives?.review}
                icon={icon(<path d="m5 12.5 4.5 4.5L19 7.5" />)}
                href="/creatives"
              />
              <Action
                title={t('make_content_with_ai', 'Make content with AI')}
                description={t(
                  'make_content_with_ai_hint',
                  'Captions and graphics in the brand of a client'
                )}
                icon={icon(
                  <path d="M11 4.5c.7 4 2.5 5.8 6.5 6.5-4 .7-5.8 2.5-6.5 6.5-.7-4-2.5-5.8-6.5-6.5 4-.7 5.8-2.5 6.5-6.5ZM18.5 15.5v5M21 18h-5" />
                )}
                onClick={() => newContent()}
              />
              <Action
                title={t('make_a_report', 'Make a client report')}
                description={t(
                  'make_a_report_hint',
                  'A month of posts as PDF or CSV'
                )}
                icon={icon(
                  <path d="M7 3.5h7l4.5 4.5v10a2.5 2.5 0 0 1-2.5 2.5H7A2.5 2.5 0 0 1 4.5 18V6A2.5 2.5 0 0 1 7 3.5ZM8.5 16v-2.5M11.5 16v-5M14.5 16v-3.5" />
                )}
                onClick={() => command('report', {})}
              />
            </div>
            <Panel
              title={t('coming_up', 'Coming up')}
              action={
                <Link href="/launches" className={link}>
                  {t('open_calendar', 'Open calendar')}
                </Link>
              }
            >
              {!scheduled && scheduledError ? (
                <LoadFailed
                  title={t('could_not_load_posts', 'Could not load the posts')}
                  onRetry={() => reloadScheduled()}
                />
              ) : !scheduled ? (
                <ListSkeleton rows={4} />
              ) : (
                <>
                  <WeekStrip posts={posts} />
                  {posts.slice(0, SHOWN).map((post) => (
                    <PostRow
                      key={`${post.id}-${post.publishDate}`}
                      post={post}
                      channels={channels}
                    />
                  ))}
                  {!posts.length && (
                    <div className="border-t border-newTableBorder px-[18px] py-[28px] text-center text-[13px] text-textItemBlur">
                      {t(
                        'nothing_in_7_days',
                        'Nothing goes out in the next 7 days. Create a post and it shows up here.'
                      )}
                    </div>
                  )}
                  {posts.length > SHOWN && (
                    <button
                      type="button"
                      onClick={() =>
                        command('status', { state: 'scheduled', list: true })
                      }
                      className="w-full h-[44px] border-t border-newTableBorder text-[13px] font-[600] text-newTableTextFocused hover:bg-boxHover"
                    >
                      {t('see_all_scheduled', 'See all scheduled posts')}
                    </button>
                  )}
                </>
              )}
            </Panel>
          </>
        )}
      </div>
    </div>
  );
};
