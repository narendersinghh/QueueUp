'use client';

import React, {
  FC,
  Fragment,
  memo,
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { tagChipStyle } from '@gitroom/frontend/components/launches/tags.component';
import { clientColor } from '@gitroom/frontend/components/launches/select.customer';
import {
  CalendarContext,
  Integrations,
  useCalendar,
  useNow,
} from '@gitroom/frontend/components/launches/calendar.context';
import dayjs from 'dayjs';
import { clickable } from '@gitroom/frontend/components/launches/helpers/clickable';
import { DatePickerPanel } from '@gitroom/frontend/components/launches/helpers/date.picker';
import { useReconnectChannel } from '@gitroom/frontend/components/layout/use.reconnect.channel';
import localizedFormat from 'dayjs/plugin/localizedFormat';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import clsx from 'clsx';
import dynamic from 'next/dynamic';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { ExistingDataContextProvider } from '@gitroom/frontend/components/launches/helpers/use.existing.data';
import { useDrag, useDrop } from 'react-dnd';
import { Integration, Post, State, Tags } from '@prisma/client';
import { useAddProvider } from '@gitroom/frontend/components/launches/add.provider.component';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { timer } from '@gitroom/helpers/utils/timer';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import isSameOrAfter from 'dayjs/plugin/isSameOrAfter';
import isSameOrBefore from 'dayjs/plugin/isSameOrBefore';
import { groupBy, sortBy, uniqBy } from 'lodash';
import {
  isBrandMark,
  PlatformIcon,
} from '@gitroom/frontend/components/ui/platform.icon.component';
import { extend } from 'dayjs';
import { isUSCitizen } from './helpers/isuscitizen.utils';
// opened from a post: its charts load with it
const StatisticsModal = dynamic(
  () =>
    import('@gitroom/frontend/components/launches/statistics').then(
      (mod) => mod.StatisticsModal
    ),
  { ssr: false }
);
const MissingReleaseModal = dynamic(
  () =>
    import('@gitroom/frontend/components/launches/missing-release.modal').then(
      (mod) => mod.MissingReleaseModal
    ),
  { ssr: false }
);
import { createPortal } from 'react-dom';
import { useClickOutside } from '@mantine/hooks';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { AddEditModal } from '@gitroom/frontend/components/new-launch/add.edit.modal.client';
import { CreationMethodBadge } from '@gitroom/frontend/components/launches/creation.method.badge';
import { deleteDialog } from '@gitroom/react/helpers/delete.dialog';
import { useVariables } from '@gitroom/react/helpers/variable.context';
import copy from 'copy-to-clipboard';
import { hasExtension } from '@gitroom/helpers/utils/has.extension';
import { stripHtmlValidation } from '@gitroom/helpers/utils/strip.html.validation';
import {
  fromUtc,
  newDayjs,
} from '@gitroom/frontend/components/layout/set.timezone';
import { Button } from '@gitroom/react/form/button';
import {
  CalendarIcon,
  ChevronUpIcon,
  RepeatIcon,
} from '@gitroom/frontend/components/ui/icons';
import { ReviewDecisionBadge } from '@gitroom/frontend/components/review-links/review.decision.badge';

// Extend dayjs with necessary plugins
extend(isSameOrAfter);
extend(isSameOrBefore);
extend(localizedFormat);

const convertTimeFormatBasedOnLocality = (time: number) => {
  if (isUSCitizen()) {
    return `${time % 12 || 12} ${time >= 12 ? 'PM' : 'AM'}`;
  } else {
    return `${time}:00`;
  }
};

// a date and time as people say them, like "Fri 25 Dec, 10:00"
const whenFormat = () =>
  isUSCitizen() ? 'ddd D MMM, h:mm A' : 'ddd D MMM, HH:mm';

export const hours = Array.from(
  {
    length: 24,
  },
  (_, i) => i
);

// The current time badge at the start of the now line
const NowTime: FC<{ time: string }> = ({ time }) => (
  <div className="rounded-full bg-newTableTextFocused px-[6px] tablet:px-[4px] text-[11px] tablet:text-[10px] leading-[18px] font-[600] tabular-nums text-white dark:text-black whitespace-nowrap shadow-[0_1px_2px_rgba(16,24,40,0.15)]">
    {time}
  </div>
);

// Current time line across the week. It ticks on its own so the grid doesn't
// re-render every minute. An absolute grid child is placed inside the grid area
// it names, here the current hour row (after the header row).
const WeekNowLine: FC<{ days: dayjs.Dayjs[] }> = ({ days }) => {
  const now = useNow();
  const todayIndex = days.findIndex((day) => day.isSame(now, 'day'));
  if (todayIndex === -1) {
    return null;
  }

  const gridRow = `${now.hour() + 2} / ${now.hour() + 3}`;
  const top = `${(now.minute() / 60) * 100}%`;
  return (
    <>
      {/* covers this hour's label with the calendar background, the time takes its place */}
      <div
        className="absolute inset-0 bg-newBgColorInner pointer-events-none"
        style={{ gridColumn: '1 / 2', gridRow }}
      >
        {/* the tablet gutter is 56px, a 12h time only fits closer to the edge */}
        <div className="absolute end-[6px] tablet:end-[3px] -translate-y-1/2" style={{ top }}>
          {/* same format as the hour labels */}
          <NowTime time={now.format(isUSCitizen() ? 'h:mm A' : 'H:mm')} />
        </div>
      </div>
      {/* a piece per day, so nothing shows through the gaps of the sticky header */}
      {days.map((day, index) => (
        <div
          key={day.format('YYYY-MM-DD')}
          className="absolute start-0 end-0 h-0 flex items-center z-[15] pointer-events-none"
          style={{ gridColumn: `${index + 2} / ${index + 3}`, gridRow, top }}
        >
          {index === todayIndex ? (
            <>
              <div className="w-[9px] h-[9px] -ms-[5px] shrink-0 rounded-full bg-newTableTextFocused ring-2 ring-newBgColorInner" />
              <div className="flex-1 h-[2px] bg-newTableTextFocused" />
            </>
          ) : (
            <div className="flex-1 h-[1px] bg-newTableTextFocused opacity-30" />
          )}
        </div>
      ))}
    </>
  );
};

// Current time line between the slots of the day view, as tall as the slot's bottom margin
const DayNowLine: FC<{ now: dayjs.Dayjs; className?: string }> = ({
  now,
  className,
}) => (
  <div
    className={clsx(
      'flex items-center h-[12px] shrink-0 pointer-events-none',
      className
    )}
  >
    {/* same format as the slot labels */}
    <div className="w-[64px] mobile:w-[60px] shrink-0 flex justify-end">
      <NowTime time={now.format(isUSCitizen() ? 'h:mm A' : 'LT')} />
    </div>
    <div className="w-[9px] h-[9px] ms-[6px] -me-[4px] shrink-0 rounded-full bg-newTableTextFocused" />
    <div className="flex-1 h-[2px] bg-newTableTextFocused" />
  </div>
);

// Shared hook for post actions (edit, delete, move, statistics)
const usePostActions = (onMutate?: () => void) => {
  const t = useT();
  const fetch = useFetch();
  const modal = useModals();
  const toaster = useToaster();
  const { integrations, reloadCalendarView, changeDate } = useCalendar();

  const mutate = useCallback(() => {
    reloadCalendarView();
    onMutate?.();
  }, [reloadCalendarView, onMutate]);

  const editPost = useCallback(
    (loadPost: any, isDuplicate?: boolean) => async () => {
      const post = {
        ...loadPost,
        publishDate: loadPost.actualDate || loadPost.publishDate,
      };

      const data = await (await fetch(`/posts/group/${post.group}`)).json();
      if (!data?.posts?.length) {
        toaster.show(t('post_not_found', 'Post not found'), 'warning');
        mutate();
        return;
      }
      const date = !isDuplicate
        ? null
        : (await (await fetch('/posts/find-slot')).json()).date;
      const publishDate = fromUtc(date || data.posts[0].publishDate);
      const ExistingData = !isDuplicate
        ? ExistingDataContextProvider
        : Fragment;
      const channel = integrations.find((f) => f.id === data.integration);
      modal.openModal({
        id: 'add-edit-modal',
        closeOnClickOutside: false,
        removeLayout: true,
        closeOnEscape: false,
        withCloseButton: false,
        fullScreen: true,
        classNames: {
          modal: 'w-[100%] max-w-[1400px] text-textColor',
        },
        children: (
          <ExistingData value={data}>
            <AddEditModal
              {...(isDuplicate
                ? {
                    onlyValues: data.posts.map(
                      ({ image, settings, content, delay }: any) => ({
                        image,
                        settings,
                        content,
                        delay,
                      })
                    ),
                    // the copy starts on the same channel, with its settings
                    // and tags
                    set: {
                      tags: (data.posts[0].tags || []).map((p: any) => ({
                        label: p.tag.name,
                        value: p.tag.name,
                      })),
                      posts:
                        channel && !channel.disabled && !channel.inBetweenSteps
                          ? [
                              {
                                integration: { id: channel.id },
                                settings: data.settings,
                              },
                            ]
                          : [],
                    },
                  }
                : {})}
              allIntegrations={integrations.map((p) => ({ ...p }))}
              reopenModal={editPost(post)}
              mutate={mutate}
              integrations={
                isDuplicate
                  ? integrations
                  : integrations
                      .slice(0)
                      .filter((f) => f.id === data.integration)
                      .map((p) => ({
                        ...p,
                        picture: data.integrationPicture,
                      }))
              }
              date={publishDate}
            />
          </ExistingData>
        ),
        size: '80%',
        title: ``,
      });
    },
    [integrations, fetch, modal, mutate, toaster, t]
  );

  const copyDebugJson = useCallback(
    (post: any) => () => {
      modal.openModal({
        title: t('copy_debug_json', 'Copy debug JSON'),
        closeOnClickOutside: true,
        closeOnEscape: true,
        withCloseButton: true,
        classNames: {
          modal: 'w-[100%] max-w-[500px]',
        },
        children: <DebugJsonModal post={post} />,
      });
    },
    [modal, t]
  );

  const deletePost = useCallback(
    (post: any) => async () => {
      if (
        !(await deleteDialog(
          t(
            'delete_one_post_question',
            'The post on {{channel}} from {{date}} will be deleted.',
            {
              channel: post.integration?.name,
              date: fromUtc(post.publishDate).format(whenFormat()),
              interpolation: { escapeValue: false },
            }
          ) +
            (post.state === 'PUBLISHED'
              ? ` ${t(
                  'delete_this_published_post_note',
                  'It is removed from QueueUp only and stays live where it was published.'
                )}`
              : ''),
          t('delete_post', 'Delete post'),
          t('delete_this_post_title', 'Delete this post?'),
          t('keep_post', 'Keep post'),
          true
        ))
      ) {
        return;
      }

      const { ok } = await fetch(`/posts/${post.group}`, {
        method: 'DELETE',
      }).catch(() => ({ ok: false }));

      if (ok) {
        toaster.show(
          t('post_deleted_successfully', 'Post deleted successfully'),
          'success'
        );
      } else {
        toaster.show(
          t('post_delete_failed', 'Could not delete the post'),
          'warning'
        );
      }

      mutate();
    },
    [toaster, t, fetch, mutate]
  );

  // moves a post to another date, by dragging it or with "Change time"
  const movePost = useCallback(
    async (post: any, newDate: dayjs.Dayjs) => {
      const from = fromUtc(post.publishDate);
      const repeating = !!post.intervalInDays;
      const save = async (date: dayjs.Dayjs, action: 'schedule' | 'update') => {
        if (!repeating) {
          changeDate(post.id, date);
        }
        const { ok } = await fetch(`/posts/${post.id}/date`, {
          method: 'PUT',
          body: JSON.stringify({
            date: date.utc().format('YYYY-MM-DDTHH:mm:ss'),
            action,
          }),
        }).catch(() => ({ ok: false }));
        return ok;
      };
      const failed = () =>
        toaster.show(
          t('post_move_failed', 'Could not move the post, please try again'),
          'warning'
        );
      let action: 'schedule' | 'update' = 'schedule';

      // Check if post is already published or queued in the past
      if (
        post.state === 'PUBLISHED' ||
        (post.state === 'QUEUE' && dayjs().isAfter(dayjs.utc(post.publishDate)))
      ) {
        const whatToDo = await new Promise<'schedule' | 'update' | 'cancel'>(
          (resolve) => {
            modal.openModal({
              title: t('what_do_you_want_to_do', 'What do you want to do?'),
              children: (
                <div className="flex flex-col">
                  <div className="text-[20px] mb-[20px]">
                    {t(
                      'post_already_published_republish_warning',
                      'This post was already published. Republishing will publish it again to'
                    )}{' '}
                    {post.integration?.name}{' '}
                    {t('republish_at', 'at')} {newDate.format('DD/MM/YYYY HH:mm')}.
                    {!!post.intervalInDays && (
                      <div className="mt-[10px]">
                        {t(
                          'republish_recurring_note',
                          'This is a recurring post: your changes apply to all future recurrences starting now.'
                        )}
                      </div>
                    )}
                  </div>
                  <div className="flex w-full gap-[10px]">
                    <div className="flex-1 flex">
                      <Button
                        type="button"
                        className="flex-1"
                        onClick={() => {
                          modal.closeAll();
                          resolve('update');
                        }}
                      >
                        {t('just_update_post_details', 'Just update the post details')}
                      </Button>
                    </div>
                    <div className="flex-1 flex">
                      <Button
                        type="button"
                        className="flex-1"
                        onClick={() => {
                          modal.closeAll();
                          resolve('schedule');
                        }}
                      >
                        {t('reschedule_post', 'Reschedule the post')}
                      </Button>
                    </div>
                  </div>
                </div>
              ),
              onClose: () => resolve('cancel'),
            });
          }
        );

        if (whatToDo === 'cancel') {
          return;
        }
        action = whatToDo;
      }

      if (!(await save(newDate, action))) {
        if (!repeating) {
          changeDate(post.id, from);
        }
        failed();
        return;
      }

      // the date to go back to, a repeating post keeps its first one. Not when
      // going back would post it right away, or when its state changed too
      const before = fromUtc(post.actualDate || post.publishDate);
      const canUndo =
        action === 'update' ||
        post.state === 'DRAFT' ||
        (post.state === 'QUEUE' && before.isAfter(newDayjs().add(1, 'minute')));
      const undo = async () => {
        // read again: the message can stay open for a while
        if (
          action !== 'update' &&
          post.state !== 'DRAFT' &&
          !before.isAfter(newDayjs())
        ) {
          toaster.show(
            t(
              'undo_move_too_late',
              'The former time already passed. Choose another time.'
            ),
            'warning'
          );
          return;
        }
        if (await save(before, action)) {
          toaster.show(
            t('post_moved_back', 'Moved back to {{date}}', {
              date: before.format(whenFormat()),
            }),
            'success'
          );
        } else {
          failed();
        }
        reloadCalendarView();
      };
      toaster.show(
        t('post_moved_from_to', 'Moved from {{from}} to {{to}}', {
          from: from.format(whenFormat()),
          to: newDate.format(whenFormat()),
        }),
        'success',
        canUndo ? { label: t('undo', 'Undo'), onClick: undo } : undefined
      );
      if (repeating || action === 'schedule') {
        reloadCalendarView();
      }
    },
    [changeDate, fetch, modal, reloadCalendarView, toaster, t]
  );

  // the same as dragging, for the keyboard and for touch screens
  const changeTime = useCallback(
    (post: any) => () => {
      modal.openModal({
        id: 'change-post-time',
        title: t('change_time', 'Change time'),
        classNames: {
          modal: 'text-textColor',
        },
        // the calendar for touch is wider
        size: window.matchMedia('(max-width: 1025px)').matches
          ? '360px'
          : '320px',
        children: (
          <ChangeTimeModal
            post={post}
            onSave={(date) => {
              modal.closeById('change-post-time');
              if (!date.isSame(fromUtc(post.publishDate), 'minute')) {
                movePost(post, date);
              }
            }}
          />
        ),
      });
    },
    [modal, movePost, t]
  );

  const openStatistics = useCallback(
    (id: string) => () => {
      modal.openModal({
        title: t('statistics', 'Statistics'),
        closeOnClickOutside: true,
        closeOnEscape: true,
        withCloseButton: true,
        classNames: {
          modal: 'w-[100%] max-w-[1400px]',
        },
        children: <StatisticsModal postId={id} />,
        size: '80%',
      });
    },
    [modal, t]
  );

  const openMissingRelease = useCallback(
    (id: string) => () => {
      modal.openModal({
        title: t('connect_post', 'Connect post'),
        closeOnClickOutside: true,
        closeOnEscape: true,
        withCloseButton: true,
        classNames: {
          modal: 'w-[100%] max-w-[800px]',
        },
        children: (
          <MissingReleaseModal postId={id} onSuccess={mutate} />
        ),
        size: '60%',
      });
    },
    [modal, t, mutate]
  );

  const openPost = useCallback(
    (post: Post) => async () => {
      // opened before the request so popup blockers still see the click
      const tab = window.open('', '_blank');
      if (!tab) {
        return;
      }
      tab.opener = null;
      let release = {
        releaseURL: '',
        pending: true,
        unavailable: false,
        reconnect: false,
      };
      try {
        release = await Promise.race([
          fetch(`/posts/${post.id}/release-url`).then((r) => r.json()),
          timer(5000).then(() => release),
        ]);
      } catch (e) {}
      if (release.unavailable) {
        tab.close();
        toaster.show(
          t('post_has_no_public_link', 'This post has no public link'),
          'warning'
        );
        return;
      }
      if (release.reconnect) {
        tab.close();
        toaster.show(
          t(
            'post_link_reconnect_channel',
            'Reconnect this channel to open the post link'
          ),
          'warning'
        );
        return;
      }
      // the platform has not released the post link yet, or the request
      // failed or took too long
      if (release.pending) {
        tab.close();
        toaster.show(
          t(
            'post_link_not_ready',
            'The post link is not available yet, please try again in a minute'
          ),
          'warning'
        );
        return;
      }
      // multi-target posts (several subreddits / communities / channels)
      // join their URLs with commas: open the first one
      tab.location.href = (release.releaseURL || post.releaseURL).split(',')[0];
    },
    [fetch, toaster, t]
  );

  return { editPost, deletePost, copyDebugJson, openStatistics, openMissingRelease, openPost, movePost, changeTime };
};

// A day view slot is a minute of the user's day, on the day in view
const slotDate = (startDate: string, time: number) =>
  newDayjs(startDate)
    .hour(Math.floor(time / 60))
    .minute(time % 60);

// One day view slot. Memoized, so the now line's minute tick doesn't re-render the slots
const DaySlotColumn: FC<{ option: any[]; startDate: string }> = memo(
  ({ option, startDate }) => {
    const calendar = useCalendar();
    return (
      <CalendarContext.Provider
        value={{
          ...calendar,
          integrations: uniqBy(
            option.flatMap((p) => p.integration),
            (p) => p.id
          ),
        }}
      >
        <CalendarColumn getDate={slotDate(startDate, option[0].time)} />
      </CalendarContext.Provider>
    );
  }
);

// a day number opens that day
const useOpenDay = () => {
  const { setFilters, customer } = useCalendar();
  return useCallback(
    (date: dayjs.Dayjs) => () => {
      const day = date.format('YYYY-MM-DD');
      setFilters({ startDate: day, endDate: day, display: 'day', customer });
    },
    [setFilters, customer]
  );
};

export const DayView = () => {
  const calendar = useCalendar();
  const { integrations, posts, postDates, startDate } = calendar;

  const options = useMemo(() => {
    const day = newDayjs(startDate);
    // a recurring post comes with all its occurrences, only this day's make slots
    const createdPosts = posts
      .filter(
        (post) =>
          postDates.get(post).format('YYYY-MM-DD') === day.format('YYYY-MM-DD')
      )
      .map((post) => {
        const date = postDates.get(post);
        return {
          integration: integrations.filter(
            (i) => i.id === post.integration.id
          ),
          image: post?.integration?.picture || '',
          identifier: post?.integration?.providerIdentifier || '',
          id: post?.integration?.id || '',
          name: post?.integration?.name || '',
          time: date.hour() * 60 + date.minute(),
        };
      });
    // posting times are minutes of the UTC day, moved to the clock of the day
    // in view (on a DST change day, the ones before the change are an hour off)
    const offset = day.hour(12).utcOffset();
    return sortBy(
      Object.values(
        groupBy(
          [
            ...createdPosts,
            ...integrations.flatMap((p) =>
              p.time.flatMap((t) => ({
                integration: p,
                identifier: p?.identifier,
                name: p?.name,
                id: p?.id,
                image: p?.picture,
                time: (((t?.time + offset) % 1440) + 1440) % 1440,
              }))
            ),
          ],
          (p: any) => p.time
        )
      ),
      (p) => p[0].time
    );
  }, [integrations, posts, postDates, startDate]);

  // the now line goes right before the first upcoming slot, only on today
  const now = useNow();
  const nowIndex = useMemo(() => {
    if (!options.length || !newDayjs(startDate).isSame(now, 'day')) {
      return -1;
    }
    const upcoming = options.findIndex((option) =>
      slotDate(startDate, option[0].time).isAfter(now)
    );
    return upcoming === -1 ? options.length : upcoming;
  }, [options, startDate, now]);

  return (
    <div className="flex flex-col gap-[10px] flex-1 relative text-newTextColor">
      <div className="absolute start-0 top-0 w-full h-full flex flex-col overflow-auto scrollbar scrollbar-thumb-fifth scrollbar-track-newBgColor pe-[4px] pt-[6px]">
        {options.map((option, index) => (
          <Fragment key={option[0].time}>
            {/* sits in the 12px gap under the previous slot */}
            {index === nowIndex && (
              <DayNowLine
                now={now}
                className={clsx(index > 0 && '-mt-[12px]')}
              />
            )}
            <div className="flex gap-[12px] mb-[12px] shrink-0">
              <div className="w-[64px] mobile:w-[60px] shrink-0 pt-[10px] text-end text-[12px] font-[500] tabular-nums whitespace-nowrap text-textItemBlur">
                {slotDate(startDate, option[0].time).format(
                  isUSCitizen() ? 'h:mm A' : 'LT'
                )}
              </div>
              <div
                key={option[0].time}
                className="flex-1 min-w-0 min-h-[56px] rounded-[10px] border border-newTableBorder overflow-hidden flex justify-center items-stretch"
              >
                <DaySlotColumn option={option} startDate={startDate} />
              </div>
            </div>
          </Fragment>
        ))}
        {nowIndex === options.length && (
          <DayNowLine now={now} className="-mt-[12px]" />
        )}
      </div>
    </div>
  );
};
export const WeekView = () => {
  const { startDate, endDate } = useCalendar();
  const t = useT();
  const gridRef = useRef<HTMLDivElement>(null);
  // open on working hours: an hour before now this week, else 8 AM
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const now = newDayjs();
    const thisWeek = !now.isBefore(newDayjs(startDate)) && !now.isAfter(newDayjs(endDate).endOf('day'));
    const hour = thisWeek ? Math.max(0, now.hour() - 1) : 8;
    const row = grid.querySelector<HTMLElement>(`[data-hour="${hour}"]`);
    if (row) grid.scrollTop = row.offsetTop - 58;
  }, [startDate, endDate]);

  const localizedDays = useMemo(() => {
    const days = [];
    const weekStart = newDayjs(startDate);
    for (let i = 0; i < 7; i++) {
      const day = weekStart.add(i, 'day');
      days.push({
        name: day.format('dddd'),
        day: day.format('L'),
        date: day,
        // the date of each hour cell, made once per week so the memoized
        // cells keep the same props when the week view renders again
        hours: hours.map((hour) => day.hour(hour).startOf('hour')),
      });
    }
    return days;
  }, [startDate]);
  const weekDays = useMemo(
    () => localizedDays.map((day) => day.date),
    [localizedDays]
  );
  const openDay = useOpenDay();
  const todayIndex = weekDays.findIndex((day) => day.isSame(newDayjs(), 'day'));

  return (
    <div className="flex flex-col text-newTextColor flex-1">
      <div className="flex-1 relative">
        <div ref={gridRef} className="grid [grid-template-columns:72px_repeat(7,_minmax(0,_1fr))] tablet:[grid-template-columns:56px_repeat(7,_minmax(104px,_1fr))] rounded-[12px] border border-newBorder bg-newBgColorInner absolute h-full start-0 top-0 w-full overflow-auto scrollbar scrollbar-thumb-fifth scrollbar-track-newBgColor">
          <div className="z-[21] bg-newBgColorInner h-[56px] border-b border-newBorder sticky top-0"></div>
          {localizedDays.map((day, index) => {
            const isToday = index === todayIndex;
            return (
              <button
                key={day.name}
                type="button"
                onClick={openDay(day.date)}
                aria-label={`${t('open_day', 'Open')} ${day.name}`}
                className="group/head bg-newBgColorInner flex justify-center items-center gap-[8px] h-[56px] border-b border-s border-newBorder sticky top-0 z-[20]"
              >
                <span
                  className={clsx(
                    'text-[13px] font-[600]',
                    isToday ? 'text-newTableTextFocused' : 'text-textItemBlur'
                  )}
                >
                  {day.date.format('ddd')}
                </span>
                <span
                  className={clsx(
                    'min-w-[30px] h-[30px] rounded-full flex items-center justify-center font-heading text-[17px] font-[600] tabular-nums transition-colors',
                    isToday
                      ? 'bg-btnPrimary text-white'
                      : 'text-newTextColor group-hover/head:bg-boxHover'
                  )}
                >
                  {day.date.date()}
                </span>
              </button>
            );
          })}
          {hours.map((hour) => (
            <Fragment key={hour}>
              <div data-hour={hour} className="relative pe-[10px] tablet:pe-[6px] pt-[6px] text-end text-[12px] font-[500] tabular-nums whitespace-nowrap text-textItemBlur">
                {convertTimeFormatBasedOnLocality(hour)}
              </div>
              {localizedDays.map((day, indexDay) => (
                <Fragment
                  key={`${startDate}-${day.date.format('YYYY-MM-DD')}-${hour}`}
                >
                  <div className="relative border-b border-s border-newTableBorder">
                    <CalendarColumn getDate={day.hours[hour]} />
                  </div>
                </Fragment>
              ))}
            </Fragment>
          ))}
          <WeekNowLine days={weekDays} />
        </div>
      </div>
    </div>
  );
};
export const MonthView = () => {
  const { startDate } = useCalendar();
  const t = useT();

  const localizedDays = useMemo(() => {
    const days = [];
    // Starting from Monday (1) to Sunday (7)
    for (let i = 1; i <= 7; i++) {
      days.push({
        name: newDayjs().day(i).format('dddd'),
        short: newDayjs().day(i).format('ddd'),
      });
    }
    return days;
  }, []);

  const calendarDays = useMemo(() => {
    const monthStart = newDayjs(startDate);
    const currentMonth = monthStart.month();

    const startOfMonth = monthStart.startOf('month');

    // Calculate the day offset for Monday (isoWeekday() returns 1 for Monday)
    const startDayOfWeek = startOfMonth.isoWeekday(); // 1 for Monday, 7 for Sunday
    const daysBeforeMonth = startDayOfWeek - 1; // Days to show from the previous month

    // Get the start date (Monday of the first week that includes this month)
    const calendarStartDate = startOfMonth.subtract(daysBeforeMonth, 'day');

    // only the weeks this month has days in (4 to 6)
    const total =
      Math.ceil((daysBeforeMonth + startOfMonth.daysInMonth()) / 7) * 7;
    const calendarDays = [];
    let currentDay = calendarStartDate;
    for (let i = 0; i < total; i++) {
      let label = 'current-month';
      if (currentDay.month() !== currentMonth) label = 'other-month';
      calendarDays.push({
        day: currentDay,
        // made once per month so the memoized cells keep the same props
        end: currentDay.endOf('day'),
        label,
      });

      // Move to the next day
      currentDay = currentDay.add(1, 'day');
    }
    return calendarDays;
  }, [startDate]);

  return (
    <div className="flex flex-col text-newTextColor flex-1">
      <div className="flex-1 flex relative">
        {/* on phones the whole month fits the width, posts show as channel avatars */}
        <div className="rounded-[12px] border border-newBorder bg-newBgColorInner absolute start-0 top-0 overflow-auto w-full h-full scrollbar scrollbar-thumb-tableBorder scrollbar-track-secondary">
        {/* a min height (not a fixed one) lets a busy week grow its row */}
        <div className="grid grid-cols-7 tablet:[grid-template-columns:repeat(7,_minmax(104px,_1fr))] mobile:!grid-cols-7 grid-rows-[36px] auto-rows-auto min-h-full">
          {localizedDays.map((day) => (
            <div
              key={day.name}
              className="z-[20] bg-newBgColorInner flex justify-center items-center h-[36px] border-b border-newBorder sticky top-0 text-[11px] font-[600] uppercase tracking-[0.06em] text-textItemBlur"
            >
              {day.short}
            </div>
          ))}
          {calendarDays.map((date, index) => (
            <div
              key={index}
              className={clsx(
                'flex min-w-0 min-h-[112px] mobile:min-h-[64px] border-b border-e border-newTableBorder [&:nth-child(7n)]:border-e-0',
                date.label === 'current-month'
                  ? 'text-newTextColor'
                  : 'text-newTextColor/40'
              )}
            >
              <CalendarColumn getDate={date.end} randomHour={true} />
            </div>
          ))}
        </div>
        </div>
      </div>
    </div>
  );
};
export const ListView = () => {
  const t = useT();
  const user = useUser();
  const { integrations, loading, listPosts, listState } = useCalendar();
  const emptyMessage =
    listState === 'scheduled'
      ? t('no_upcoming_posts', 'No upcoming posts scheduled')
      : listState === 'draft'
      ? t('no_draft_posts', 'No draft posts')
      : listState === 'published'
      ? t('no_published_posts', 'No published posts')
      : listState === 'failed'
      ? t('no_failed_posts', 'No failed posts')
      : t('no_posts', 'No posts');

  // Use shared post actions hook
  const { editPost, deletePost, copyDebugJson, openStatistics, openMissingRelease, openPost, changeTime } = usePostActions();

  // Group posts by date
  const groupedPosts = useMemo(() => {
    const groups: { [key: string]: any[] } = {};
    listPosts.forEach((post) => {
      const dateKey = fromUtc(post.publishDate).format('YYYY-MM-DD');
      if (!groups[dateKey]) {
        groups[dateKey] = [];
      }
      groups[dateKey].push(post);
    });
    // in the order of the list: published and failed posts come latest first
    return Object.entries(groups);
  }, [listPosts]);

  if (loading) {
    return (
      <div className="flex flex-col flex-1 items-center justify-center">
        <div className="text-[13px] text-textItemBlur animate-pulse">
          {t('loading', 'Loading...')}
        </div>
      </div>
    );
  }

  if (listPosts.length === 0) {
    return (
      <div className="flex flex-col flex-1 items-center justify-center gap-[8px] text-center py-[48px]">
        <div className="w-[40px] h-[40px] rounded-[10px] bg-newBgLineColor text-textItemBlur flex items-center justify-center mb-[4px]">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <rect x="3.5" y="5" width="17" height="15.5" rx="3" stroke="currentColor" strokeWidth="1.7" />
            <path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          </svg>
        </div>
        <div className="text-[14px] font-[600] text-newTextColor">
          {emptyMessage}
        </div>
        <div className="text-[13px] text-textItemBlur">
          {t(
            'list_empty_hint',
            'Posts you create will show up here, grouped by day.'
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-[10px] flex-1 relative text-newTextColor">
      <div className="absolute start-0 top-0 w-full h-full flex flex-col overflow-auto scrollbar scrollbar-thumb-fifth scrollbar-track-newBgColor rounded-[12px] border border-newBorder">
        {groupedPosts.map(([dateKey, datePosts]) => (
          <Fragment key={dateKey}>
            <div className="sticky top-0 z-[20] h-[36px] shrink-0 px-[16px] flex items-center gap-[8px] bg-newTableHeader border-b border-newTableBorder text-[12px] font-[600] uppercase tracking-[0.04em] text-textItemBlur">
              <span>
                {newDayjs(dateKey).format(isUSCitizen() ? 'dddd, MMMM D, YYYY' : 'dddd, D MMMM YYYY')}
              </span>
              <span className="ms-auto normal-case tracking-normal font-[500] tabular-nums">
                {datePosts.length}
              </span>
            </div>
            <div className="flex flex-col gap-[8px] p-[12px] border-b border-newTableBorder last:border-b-0">
              {datePosts.map((post) => (
                <CalendarItem
                  key={post.id}
                  display="day"
                  isBeforeNow={false}
                  date={fromUtc(post.publishDate)}
                  state={post.state}
                  statistics={openStatistics(post.id)}
                  missingRelease={openMissingRelease(post.id)}
                  openPost={openPost(post)}
                  editPost={editPost(post, false)}
                  duplicatePost={editPost(post, true)}
                  copyDebugJson={user?.isSuperAdmin ? copyDebugJson(post) : undefined}
                  post={post}
                  integrations={integrations}
                  deletePost={deletePost(post)}
                  changeTime={changeTime(post)}
                  showTime={true}
                />
              ))}
            </div>
          </Fragment>
        ))}
      </div>
    </div>
  );
};

export const Calendar = () => {
  const { display } = useCalendar();
  return (
    <>
      {display === 'list' ? (
        <ListView />
      ) : display === 'day' ? (
        <DayView />
      ) : display === 'week' ? (
        <WeekView />
      ) : (
        <MonthView />
      )}
    </>
  );
};
export const CalendarColumn: FC<{
  getDate: dayjs.Dayjs;
  randomHour?: boolean;
}> = memo((props) => {
  const t = useT();

  const { getDate, randomHour } = props;
  const user = useUser();
  const {
    integrations,
    posts,
    postDates,
    display,
    reloadCalendarView,
    customer,
    sets,
    signature,
    loading,
    currentHour,
  } = useCalendar();
  const modal = useModals();
  const fetch = useFetch();
  const toaster = useToaster();

  // Use shared post actions hook
  const { editPost, deletePost, copyDebugJson, openStatistics, openMissingRelease, openPost, movePost, changeTime } = usePostActions();
  const postList = useMemo(() => {
    const byTime = (list: typeof posts) =>
      sortBy(list, (post) => postDates.get(post).valueOf());
    if (display === 'week') {
      const start = getDate.startOf('hour').valueOf();
      const end = getDate.endOf('hour').valueOf();
      return byTime(
        posts.filter((post) => {
          const time = postDates.get(post).valueOf();
          return time >= start && time < end;
        })
      );
    }
    const format = display === 'day' ? 'YYYY-MM-DD HH:mm' : 'DD/MM/YYYY';
    const cell = getDate.format(format);
    return byTime(
      posts.filter((post) => postDates.get(post).format(format) === cell)
    );
  }, [posts, postDates, display, getDate]);
  const [showAll, setShowAll] = useState(false);
  const showAllFunc = useCallback(() => {
    setShowAll(true);
  }, []);
  const showLessFunc = useCallback(() => {
    setShowAll(false);
  }, []);
  const list = useMemo(() => {
    if (showAll) {
      return postList;
    }
    // a failed post is never folded away behind the others
    return sortBy(postList, (post) => (post.state === 'ERROR' ? 0 : 1)).slice(
      0,
      3
    );
  }, [postList, showAll]);
  const foldedFailed = postList.filter(
    (post) => post.state === 'ERROR' && !list.includes(post)
  ).length;

  // currentHour comes from one shared clock, so passed hours get blocked
  // while the calendar stays open
  const isBeforeNow = useMemo(
    () => getDate.startOf('hour').isBefore(currentHour),
    [getDate, currentHour]
  );

  const [{ canDrop }, drop] = useDrop(() => ({
    accept: 'post',
    drop: async (item: any) => {
      if (isBeforeNow) return;

      const from = fromUtc(item.publishDate);
      // dropped where it was
      if (
        from.isSame(
          getDate,
          display === 'month' ? 'day' : display === 'week' ? 'hour' : 'minute'
        )
      ) {
        return;
      }

      // a month cell is a whole day: the post keeps its time
      const cellDate =
        display === 'month'
          ? getDate
              .hour(from.hour())
              .minute(from.minute())
              .second(0)
              .millisecond(0)
          : getDate;
      // a time that already passed today would post it right away
      const newDate = cellDate.isBefore(newDayjs())
        ? newDayjs().add(10, 'minute').second(0)
        : cellDate;

      const post = posts.find((p) => p.id === item.id);
      if (post) {
        await movePost({ ...post, publishDate: item.publishDate }, newDate);
      }
    },
    collect: (monitor) => ({
      canDrop: isBeforeNow ? false : !!monitor.canDrop() && !!monitor.isOver(),
    }),
  }), [posts, isBeforeNow, getDate, display, movePost]);

  // the time of a post added from here. A month cell is a whole day: the first
  // free posting time of its channels that is still to come
  const newPostDate = useCallback(() => {
    const now = newDayjs();
    const soon = now.add(10, 'minute');
    if (!randomHour) {
      return getDate.isBefore(now) ? soon : getDate;
    }
    // posting times are minutes of the UTC day (see the day view)
    const offset = getDate.hour(12).utcOffset();
    const times = sortBy(
      integrations.flatMap((p) =>
        p.time.map((time) => (((time.time + offset) % 1440) + 1440) % 1440)
      )
    )
      .map((time) =>
        getDate
          .startOf('day')
          .hour(Math.floor(time / 60))
          .minute(time % 60)
      )
      .filter((time) => time.isAfter(now));
    return (
      times.find(
        (time) => !postList.some((p) => postDates.get(p).isSame(time, 'minute'))
      ) ||
      times[0] ||
      (getDate.isSame(now, 'day') ? soon : getDate.startOf('day').hour(10))
    );
  }, [getDate, randomHour, integrations, postList, postDates]);

  const addModal = useCallback(async () => {
    const set: any = !sets.length
      ? undefined
      : await new Promise((resolve) => {
          modal.openModal({
            title: t('select_set', 'Start from a template?'),
            closeOnClickOutside: true,
            closeOnEscape: true,
            withCloseButton: true,
            onClose: () => resolve('exit'),
            children: (
              <SetSelectionModal
                sets={sets}
                onSelect={(selectedSet) => {
                  resolve(selectedSet);
                  modal.closeAll();
                }}
                onContinueWithoutSet={() => {
                  resolve(undefined);
                  modal.closeAll();
                }}
              />
            ),
          });
        });

    if (set === 'exit') return;

    modal.openModal({
      id: 'add-edit-modal',
      closeOnClickOutside: false,
      removeLayout: true,
      closeOnEscape: false,
      withCloseButton: false,
      fullScreen: true,
      classNames: {
        modal: 'w-[100%] max-w-[1400px] text-textColor',
      },
      children: (
        <AddEditModal
          allIntegrations={integrations.map((p) => ({
            ...p,
          }))}
          integrations={integrations.slice(0).map((p) => ({
            ...p,
          }))}
          customer={customer || undefined}
          mutate={reloadCalendarView}
          {...(signature?.id && !set
            ? {
                onlyValues: [
                  {
                    content: '\n' + signature.content,
                  },
                ],
              }
            : {})}
          date={newPostDate()}
          {...(set?.content ? { set: JSON.parse(set.content) } : {})}
          reopenModal={() => ({})}
        />
      ),
      size: '80%',
    });
  }, [integrations, newPostDate, sets, signature, reloadCalendarView, customer]);

  const addProvider = useAddProvider();
  const openDay = useOpenDay();
  return (
    <div
      className={clsx(
        'flex flex-col w-full min-h-full relative transition-colors',
        // passed cells get a faint tint instead of a pattern
        isBeforeNow && 'bg-newTextColor/[0.025] cursor-not-allowed',
        loading && 'animate-pulse',
        canDrop && 'bg-boxFocused ring-2 ring-inset ring-btnPrimary'
      )}
      ref={drop as any}
    >
      {display === 'month' && (
        <div className="pt-[6px] px-[6px] mobile:pt-[4px] mobile:px-0 flex justify-start mobile:justify-center">
          {/* every day number gets the same box so only today's is filled */}
          <button
            type="button"
            onClick={openDay(getDate)}
            aria-label={`${t('open_day', 'Open')} ${getDate.format('D MMMM')}`}
            className={clsx(
              'h-[24px] min-w-[24px] px-[6px] mobile:h-[20px] mobile:min-w-[20px] mobile:px-[4px] rounded-full flex items-center justify-center text-[12px] mobile:text-[11px] font-[600] tabular-nums',
              getDate.isSame(currentHour, 'day')
                ? 'bg-btnPrimary text-white'
                : 'hover:bg-boxHover'
            )}
          >
            {getDate.date()}
          </button>
        </div>
      )}
      <div
        className={clsx(
          'relative flex flex-col grow shrink-0 text-newTextColor',
          display === 'month'
            ? 'min-h-[60px] mobile:min-h-[36px]'
            : display === 'week'
            ? 'min-h-[52px]'
            : 'min-h-[56px]'
        )}
      >
        <div
          className={clsx(
            'flex-col text-[12px] pointer w-full flex gap-[4px] scrollbar scrollbar-thumb-tableBorder scrollbar-track-secondary',
            list.length > 0 &&
              (display === 'month'
                ? 'px-[4px] pt-[4px] mobile:px-[2px] mobile:pt-[2px]'
                : 'px-[4px] pt-[4px]'),
            isBeforeNow ? 'flex-1' : 'cursor-pointer',
            isBeforeNow && postList.length === 0 && 'col-calendar',
            // the "Date passed" hint is wider than a phone month cell
            display === 'month' && 'mobile:before:hidden',
            display === 'day' &&
              list.length > 0 &&
              '!grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] mobile:grid-cols-1 !gap-[8px] !p-[8px]'
          )}
        >
          {loading && (
            <div className="h-full w-full p-[4px] animate-pulse absolute left-0 top-0 z-[50]">
              <div className="h-full w-full bg-newBgLineColor rounded-[8px]" />
            </div>
          )}
          {list.map((post) => (
            <div
              key={post.id}
              className="relative flex flex-col justify-center items-center"
            >
              <div className="relative w-full flex flex-col items-center">
                <CalendarItem
                  display={display as 'day' | 'week' | 'month'}
                  isBeforeNow={isBeforeNow}
                  date={getDate}
                  state={post.state}
                  statistics={openStatistics(post.id)}
                  missingRelease={openMissingRelease(post.id)}
                  openPost={openPost(post)}
                  editPost={editPost(post, false)}
                  duplicatePost={editPost(post, true)}
                  copyDebugJson={user?.isSuperAdmin ? copyDebugJson(post) : undefined}
                  post={post}
                  integrations={integrations}
                  deletePost={deletePost(post)}
                  changeTime={changeTime(post)}
                />
              </div>
            </div>
          ))}
          {!showAll && postList.length > 3 && (
            <button
              type="button"
              aria-expanded={false}
              aria-label={
                foldedFailed
                  ? t(
                      'show_more_posts_failed',
                      'Show {{count}} more posts, {{failed}} failed',
                      { count: postList.length - 3, failed: foldedFailed }
                    )
                  : t('show_more_posts', 'Show {{count}} more posts', {
                      count: postList.length - 3,
                    })
              }
              className="self-start min-h-[24px] px-[6px] py-[2px] rounded-[6px] text-[11px] text-start font-[600] text-textItemBlur hover:text-newTextColor hover:bg-boxHover cursor-pointer mobile:self-center"
              onClick={showAllFunc}
            >
              +{postList.length - 3}
              <span className={clsx(display === 'month' && 'mobile:hidden')}>
                {' '}
                {t('more', 'more')}
              </span>
              {!!foldedFailed && (
                <span className="text-red-600 dark:text-red-400">
                  ,{' '}
                  {t('count_failed_short', '{{count}} failed', {
                    count: foldedFailed,
                  })}
                </span>
              )}
            </button>
          )}
          {showAll && postList.length > 3 && (
            <button
              type="button"
              aria-expanded={true}
              aria-label={t('show_less_posts', 'Show less')}
              className="self-start min-h-[24px] px-[6px] py-[2px] rounded-[6px] text-[11px] font-[600] text-textItemBlur hover:text-newTextColor hover:bg-boxHover cursor-pointer mobile:self-center"
              onClick={showLessFunc}
            >
              <span className={clsx(display === 'month' && 'mobile:hidden')}>
                {t('show_less', '- Show less')}
              </span>
              {display === 'month' && (
                <ChevronUpIcon size={16} className="hidden mobile:inline" />
              )}
            </button>
          )}
        </div>
        {!isBeforeNow && (
          <div
            className="p-[4px] mobile:p-[2px] flex-1 flex"
            onClick={integrations.length ? addModal : addProvider}
          >
            <div
              className={clsx(
                display === ('month' as any)
                  ? 'flex-1 min-h-[24px] w-full'
                  : !postList.length
                  ? 'min-h-full w-full'
                  : 'min-h-[24px] w-full',
                'flex items-center justify-center cursor-pointer'
              )}
            >
              {display !== 'day' && (
                <div className="group w-full h-full flex justify-center items-center">
                  {/* z-[16]: above the now line (z-[15]), under the sticky day headers (z-[20]) */}
                  <div
                    className={`group-hover:before:content-["+"] flex justify-center items-center rounded-[6px] transition-colors w-full h-full min-h-[20px] text-[16px] font-[500] leading-none text-textItemFocused group-hover:bg-boxFocused relative z-[16]`}
                  />
                </div>
              )}
              {display === 'day' && (
                <div
                  className={`group/day w-full h-full rounded-[8px] px-[12px] min-h-[36px] transition-colors hover:bg-boxHover flex justify-start items-center gap-[12px]`}
                >
                  <span className="shrink-0 text-[13px] font-[600] text-textItemBlur group-hover/day:text-textItemFocused">
                    + {t('add_a_post', 'Add a post')}
                  </span>
                  <span className="text-[12px] text-textItemBlur truncate">
                    {integrations.length === 1
                      ? integrations[0].name
                      : `${integrations.length} ${t(
                          'channels_post_at_this_time',
                          'channels usually post at this time'
                        )}`}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
});
const CalendarItem: FC<{
  date: dayjs.Dayjs;
  isBeforeNow: boolean;
  editPost: () => void;
  duplicatePost: () => void;
  copyDebugJson?: () => void;
  deletePost: () => void;
  changeTime: () => void;
  statistics: () => void;
  missingRelease?: () => void;
  openPost: () => void;
  integrations: Integrations[];
  state: State;
  display: 'day' | 'week' | 'month';
  showTime?: boolean;
  post: Post & {
    thumbnail?: string;
    integration: Integration;
    tags: {
      tag: Tags;
    }[];
  };
}> = memo((props) => {
  const t = useT();
  const {
    editPost,
    statistics,
    duplicatePost,
    copyDebugJson,
    post,
    date,
    isBeforeNow,
    display,
    deletePost,
    changeTime,
    missingRelease,
    openPost,
    integrations,
  } = props;
  // the next runs of a repeating post are still to be published
  const state =
    props.state === 'PUBLISHED' &&
    !!post.intervalInDays &&
    dayjs.utc(post.publishDate).isAfter(dayjs())
      ? 'QUEUE'
      : props.state;
  const { disableXAnalytics } = useVariables();
  // the client's colour, as on its folder in the channels panel
  const channel = useMemo(
    () => integrations.find((p) => p.id === post.integration?.id),
    [integrations, post.integration?.id]
  );
  const client = channel?.customer;
  const accent = clientColor(client?.id);
  const user = useUser();
  const brandMark = isBrandMark(post.integration?.providerIdentifier);
  const showCreationMethodBadge =
    user?.impersonate &&
    post.creationMethod &&
    post.creationMethod !== 'UNKNOWN';
  const preview = useCallback(() => {
    window.open(`/p/` + post.id + '?share=true', '_blank');
  }, [post]);
  const [{ opacity }, dragRef] = useDrag(
    () => ({
      type: 'post',
      item: {
        id: post.id,
        interval: !!post.intervalInDays,
        publishDate: post.publishDate,
      },
      collect: (monitor) => ({
        opacity: monitor.isDragging() ? 0 : 1,
      }),
    }),
    [post.id, post.publishDate, post.intervalInDays]
  );
  const compact = display === 'month';
  const time = fromUtc(post.publishDate).format(
    isUSCitizen() ? 'h:mm A' : 'HH:mm'
  );
  // one list for the bar over a hovered card and the menu of touch screens
  const actions: {
    label: string;
    icon: ReactNode;
    run: () => void;
    destructive?: boolean;
  }[] = [
    // a post that is still waiting for its time
    ...(state === 'DRAFT' ||
    (state === 'QUEUE' && dayjs.utc(post.publishDate).isAfter(dayjs()))
      ? [
          {
            label: t('change_time', 'Change time'),
            icon: <ChangeTime />,
            run: changeTime,
          },
        ]
      : []),
    ...(copyDebugJson
      ? [
          {
            label: t('copy_debug_json', 'Copy debug JSON'),
            icon: <CopyDebug />,
            run: copyDebugJson,
          },
        ]
      : []),
    ...((state === 'PUBLISHED' || state === 'ERROR') &&
    !post.intervalInDays &&
    post.releaseURL?.startsWith('http')
      ? [
          {
            label: t('open_post', 'Open post'),
            icon: <OpenPost />,
            run: openPost,
          },
        ]
      : []),
    ...((post.integration.providerIdentifier === 'x' && disableXAnalytics) ||
    !post.releaseId ||
    (state !== 'PUBLISHED' && state !== 'ERROR') ||
    (post.releaseId === 'missing' && !missingRelease)
      ? []
      : [
          {
            label: t('post_statistics', 'Post statistics'),
            icon: <Statistics />,
            run: post.releaseId === 'missing' ? missingRelease! : statistics,
          },
        ]),
    {
      label: t('preview_post', 'Preview post'),
      icon: <Preview />,
      run: preview,
    },
    {
      label: t('duplicate_post', 'Duplicate post'),
      icon: <Duplicate />,
      run: duplicatePost,
    },
    {
      label: t('delete_post', 'Delete post'),
      icon: <DeletePost />,
      run: deletePost,
      destructive: true,
    },
  ];
  const actionClass =
    'w-[22px] h-[22px] rounded-[6px] flex items-center justify-center cursor-pointer text-textItemBlur hover:text-newTextColor hover:bg-boxHover [&_svg]:w-[13px] [&_svg]:h-[13px]';
  // the channel avatar with its platform icon. The avatar, text and time of a
  // past post are faded, the card isn't: a brand mark can't be (see
  // isBrandMark). The mark is also bigger than this avatar, so it sits next to it
  // and not on it (above the now line, z-[15]), and the avatar-only cards of
  // the phone month view go without it
  const avatar = (
    <div
      className={clsx(
        'relative shrink-0',
        brandMark &&
          (compact
            ? 'flex items-center'
            : 'flex flex-col items-start gap-[3px]')
      )}
    >
      <img
        className={clsx(
          'rounded-full object-cover',
          // a month chip is too narrow for both, the mark stands for the channel
          compact && brandMark && 'hidden mobile:block',
          compact
            ? 'w-[16px] h-[16px] mobile:w-[20px] mobile:h-[20px]'
            : 'w-[18px] h-[18px]',
          isBeforeNow && 'opacity-60'
        )}
        src={post.integration.picture! || '/no-picture.jpg'}
        alt={post.integration?.name || ''}
        onError={(e) => {
          if (!e.currentTarget.src.endsWith('/no-picture.jpg')) {
            e.currentTarget.src = '/no-picture.jpg';
          }
        }}
      />
      <PlatformIcon
        identifier={post.integration?.providerIdentifier}
        size={compact ? 9 : 10}
        inactive={isBeforeNow}
        className={clsx(
          brandMark
            ? 'relative z-[16]'
            : 'absolute z-10 -bottom-[2px] -end-[3px]'
        )}
        iconClassName="rounded-full ring-[1.5px] ring-newBgColorInner"
        markClassName={clsx('bg-newBgColorInner', compact && 'mobile:hidden')}
      />
    </div>
  );
  const status =
    state === 'ERROR' ? (
      <div
        className="shrink-0 w-[14px] h-[14px] rounded-full bg-red-500 flex items-center justify-center text-white text-[9px] font-[700] cursor-pointer"
        role="img"
        aria-label={t('channel_failed', 'Failed')}
        data-tooltip-id="tooltip"
        data-tooltip-class-name="!max-w-[400px] break-words"
        data-tooltip-content={
          post.error ||
          t(
            'network_gave_no_reason',
            'The network did not say why. Check the post, then try again.'
          )
        }
      >
        !
      </div>
    ) : state === 'PUBLISHED' ? (
      <div
        className={clsx(
          'shrink-0 w-[14px] h-[14px] rounded-full bg-emerald-500 flex items-center justify-center text-white',
          compact && 'mobile:hidden'
        )}
        data-tooltip-id="tooltip"
        data-tooltip-content={t('published', 'Published')}
      >
        <svg width="8" height="8" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path d="M2.5 6.2 5 8.5l4.5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    ) : state === 'DRAFT' ? (
      display === 'day' ? (
        <div className="shrink-0 h-[16px] px-[5px] rounded-[4px] bg-newBgLineColor text-textItemBlur text-[10px] font-[600] leading-[16px] uppercase tracking-[0.04em]">
          {t('draft', 'Draft')}
        </div>
      ) : (
        // narrow cells: a pencil dot, the tooltip names it
        <div
          className={clsx(
            'shrink-0 w-[14px] h-[14px] rounded-full bg-textItemBlur text-newBgColorInner flex items-center justify-center',
            compact && 'mobile:hidden'
          )}
          data-tooltip-id="tooltip"
          data-tooltip-content={t('draft', 'Draft')}
        >
          <svg width="8" height="8" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M4 20h4L19 9l-4-4L4 16v4Z" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
          </svg>
        </div>
      )
    ) : null;
  const text =
    stripHtmlValidation('none', post.content, false, true, false) ||
    t('no_content', 'no content');
  return (
    <div
      // @ts-ignore
      ref={dragRef}
      // z-[16]: the card sits above the week now line (z-[15]), which would
      // otherwise cross out its time, and under the sticky day headers (z-[20])
      className="w-full flex flex-col relative z-[16] group/post"
      style={{
        opacity,
      }}
    >
      {showCreationMethodBadge && (
        <div className="absolute -bottom-[4px] -right-[4px] z-10">
          <CreationMethodBadge
            creationMethod={post.creationMethod}
            ringColor="var(--new-bgColor)"
          />
        </div>
      )}
      <div
        {...clickable(editPost)}
        title={client?.name || undefined}
        style={
          accent
            ? {
                borderInlineStartColor: accent,
                backgroundColor: `color-mix(in srgb, ${accent} 9%, var(--new-bgColorInner))`,
              }
            : undefined
        }
        className={clsx(
          'relative w-full flex rounded-[8px] border bg-newBgColorInner cursor-pointer text-start transition-shadow hover:shadow-[0_2px_8px_rgba(16,24,40,0.10)]',
          accent && 'border-s-[3px]',
          state === 'ERROR' ? 'border-red-500/50' : 'border-newBorder',
          compact
            ? 'flex-col gap-[1px] px-[6px] py-[4px] mobile:px-[2px] mobile:py-[2px] mobile:border-s'
            : 'flex-col gap-[4px] px-[8px] tablet:px-[6px] py-[6px]'
        )}
      >
        {compact ? (
          <>
            <div className="w-full min-w-0 flex items-center gap-[5px] mobile:justify-center">
              {avatar}
              <span
                className={clsx(
                  'flex-1 min-w-0 truncate text-[11px] leading-[16px] font-[600] tabular-nums text-newTextColor/60 mobile:hidden',
                  isBeforeNow && 'opacity-60'
                )}
              >
                {time}
              </span>
              {!!post.intervalInDays && <Repeats className="mobile:hidden" />}
              <ReviewDecisionBadge
                group={post.group}
                className="mobile:hidden"
              />
              {status}
            </div>
            <div
              className={clsx(
                'w-full min-w-0 truncate text-[12px] leading-[16px] text-newTextColor mobile:hidden',
                isBeforeNow && 'opacity-60'
              )}
            >
              {text}
            </div>
          </>
        ) : (
          <>
            <div
              className={clsx(
                'flex gap-[5px] tablet:gap-[4px] min-w-0',
                brandMark ? 'items-start' : 'items-center'
              )}
            >
              {avatar}
              <span
                className={clsx(
                  'min-w-0 truncate text-[11px] tablet:text-[10px] leading-[18px] font-[600] tabular-nums text-newTextColor/60 whitespace-nowrap',
                  isBeforeNow && 'opacity-60'
                )}
              >
                {time}
              </span>
              {/* a wide card has room for the channel's name */}
              {display === 'day' && (
                <span
                  className={clsx(
                    'min-w-0 truncate text-[11px] leading-[18px] font-[500] text-textItemBlur',
                    isBeforeNow && 'opacity-60'
                  )}
                >
                  {post.integration?.name}
                </span>
              )}
              {!!post.intervalInDays && <Repeats />}
              <ReviewDecisionBadge group={post.group} />
              <span className="flex-1" />
              {display === 'week' ? (
                // a week cell is narrow: the state sits on the corner
                !!status && (
                  <div className="absolute -top-[5px] -end-[5px] z-[17] flex rounded-full bg-newBgColorInner ring-2 ring-newBgColorInner">
                    {status}
                  </div>
                )
              ) : (
                status
              )}
              {display === 'day' && <PostMenu actions={actions} />}
            </div>
            <div
              className={clsx(
                'flex items-start gap-[8px]',
                isBeforeNow && 'opacity-60'
              )}
            >
              <div className="flex-1 min-w-0 text-[12px] leading-[16px] text-newTextColor break-words line-clamp-2">
                {text}
              </div>
              {!!post.thumbnail &&
                !hasExtension(post.thumbnail, 'mp4') &&
                !hasExtension(post.thumbnail, 'pdf') && (
                <img
                  src={post.thumbnail}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                  className={clsx(
                    'shrink-0 rounded-[6px] object-cover bg-newBgLineColor',
                    display === 'week'
                      ? 'w-[32px] h-[32px] tablet:hidden'
                      : 'w-[40px] h-[40px]'
                  )}
                />
              )}
              {/* a week cell has no room for it next to the time */}
              {display === 'week' && <PostMenu actions={actions} />}
            </div>
            {post.tags.length > 0 && (
              <div className="flex flex-wrap gap-[4px]">
                {post.tags.map((p) => (
                  <span
                    key={p.tag.name}
                    className="max-w-full truncate h-[16px] px-[6px] rounded-full text-[10px] font-[600] leading-[16px] bg-btnPrimary text-white"
                    style={tagChipStyle(p.tag.color)}
                  >
                    {p.tag.name}
                  </span>
                ))}
              </div>
            )}
            {display === 'day' && state === 'ERROR' && (
              <FailedReason
                reason={post.error}
                channel={channel}
                editPost={editPost}
              />
            )}
          </>
        )}
      </div>
      {/* the post actions float over the top of the card while it is hovered, or
          while the keyboard is on it */}
      <div
        className={clsx(
          'hidden group-hover/post:flex group-focus-within/post:flex [@media(hover:none)]:!hidden absolute -top-[13px] end-[4px] z-[19] h-[26px] items-center gap-[1px] px-[2px] rounded-[8px] bg-newBgColorInner border border-newBorder shadow-[0_4px_12px_rgba(16,24,40,0.14)]',
          compact && 'mobile:!hidden'
        )}
      >
        {actions.map((action) => (
          <button
            key={action.label}
            type="button"
            aria-label={action.label}
            className={clsx(
              actionClass,
              action.destructive && 'hover:!text-red-500'
            )}
            onClick={action.run}
          >
            {action.icon}
          </button>
        ))}
      </div>
    </div>
  );
});
// why a post failed and the button that fixes it, on the cards with room for it
const FailedReason: FC<{
  reason?: string | null;
  channel?: Integrations;
  editPost: () => void;
}> = ({ reason, channel, editPost }) => {
  const t = useT();
  const reconnect = useReconnectChannel();
  const disconnected = !!channel?.refreshNeeded;
  return (
    <div className="flex flex-wrap items-center gap-[8px]">
      <div className="flex-1 min-w-[180px] text-[12px] leading-[16px] font-[500] text-red-600 dark:text-red-400 break-words">
        {reason ||
          (disconnected
            ? t(
                'channel_login_ended',
                'The login of {{channel}} ended. Reconnect it, then try again.',
                {
                  channel: channel?.name,
                  interpolation: { escapeValue: false },
                }
              )
            : t(
                'network_gave_no_reason',
                'The network did not say why. Check the post, then try again.'
              ))}
      </div>
      <button
        type="button"
        onClick={(e) => {
          // the card around it opens the post
          e.stopPropagation();
          if (disconnected) {
            reconnect(channel!);
            return;
          }
          editPost();
        }}
        className="shrink-0 h-[32px] mobile:h-[44px] px-[12px] rounded-[8px] border border-btnBorder bg-btnSimple text-btnText text-[13px] font-[600] whitespace-nowrap hover:bg-btnHover transition-colors"
      >
        {disconnected
          ? t('reconnect', 'Reconnect')
          : t('fix_and_try_again', 'Fix and try again')}
      </button>
    </div>
  );
};
const ChangeTimeModal: FC<{
  post: any;
  onSave: (date: dayjs.Dayjs) => void;
}> = ({ post, onSave }) => {
  const t = useT();
  const { closeCurrent } = useModals();
  const [date, setDate] = useState(() => fromUtc(post.publishDate));
  const [passed, setPassed] = useState(false);
  // the layout of the phone sheets fits a phone better than the popover's
  const [sheet] = useState(
    () => window.matchMedia('(max-width: 1025px)').matches
  );
  return (
    <div className="flex flex-col gap-[16px]">
      <div className="text-[14px] text-textItemBlur">
        {post.integration?.name} ·{' '}
        {fromUtc(post.publishDate).format(whenFormat())}
      </div>
      <div>
        <DatePickerPanel
          date={date}
          onChange={(day) => {
            setDate(day);
            setPassed(false);
          }}
          sheet={sheet}
        />
      </div>
      {passed && (
        <div
          role="alert"
          className="text-[13px] font-[500] text-red-600 dark:text-red-400"
        >
          {t('choose_a_later_time', 'Choose a time that is still to come.')}
        </div>
      )}
      <div className="flex justify-end gap-[8px]">
        <Button secondary={true} onClick={closeCurrent}>
          {t('cancel', 'Cancel')}
        </Button>
        <Button
          onClick={() => {
            if (!date.isAfter(newDayjs())) {
              setPassed(true);
              return;
            }
            onSave(date);
          }}
        >
          {t('move_post', 'Move post')}
        </Button>
      </div>
    </div>
  );
};
// the actions of a post on touch screens, where nothing can be hovered
const PostMenu: FC<{
  actions: {
    label: string;
    icon: ReactNode;
    run: () => void;
    destructive?: boolean;
  }[];
}> = ({ actions }) => {
  const t = useT();
  const [open, setOpen] = useState<false | { end: number; y: number }>(false);
  const [button, setButton] = useState<HTMLButtonElement | null>(null);
  const [menu, setMenu] = useState<HTMLDivElement | null>(null);
  useClickOutside(() => setOpen(false), null, [button, menu]);

  // the menu does not follow the card when the list scrolls
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    document.addEventListener('scroll', close, true);
    return () => document.removeEventListener('scroll', close, true);
  }, [open]);

  return (
    <>
      <button
        ref={setButton}
        type="button"
        aria-label={t('more_actions', 'More actions')}
        aria-haspopup="menu"
        aria-expanded={!!open}
        onClick={(e) => {
          e.stopPropagation();
          const box = e.currentTarget.getBoundingClientRect();
          // up from the button when there is no room under it
          const height = actions.length * 46 + 12;
          setOpen(
            open
              ? false
              : {
                  end: window.innerWidth - box.right,
                  y:
                    box.bottom + height > window.innerHeight - 10
                      ? Math.max(10, box.top - height)
                      : box.bottom,
                }
          );
        }}
        className="hidden [@media(hover:none)]:flex shrink-0 w-[36px] h-[32px] -my-[7px] -me-[8px] items-center justify-center text-textItemBlur"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="5" cy="12" r="1.9" />
          <circle cx="12" cy="12" r="1.9" />
          <circle cx="19" cy="12" r="1.9" />
        </svg>
      </button>
      {!!open &&
        createPortal(
          <div
            ref={setMenu}
            role="menu"
            style={{ right: open.end, top: open.y }}
            // a portal still sends its clicks to the card it belongs to
            onClick={(e) => e.stopPropagation()}
            className="fixed p-[6px] bg-newBgColorInner text-newTextColor shadow-menu flex flex-col gap-[2px] z-[100] rounded-[12px] border border-newBorder text-nowrap"
          >
            {actions.map((action) => (
              <button
                key={action.label}
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  action.run();
                }}
                className={clsx(
                  'flex gap-[10px] items-center h-[44px] px-[10px] rounded-[8px] text-[14px] text-start transition-colors hover:bg-boxHover',
                  action.destructive && 'text-red-500'
                )}
              >
                <span
                  className={clsx(
                    'w-[18px] flex justify-center [&_svg]:w-[18px] [&_svg]:h-[18px]',
                    !action.destructive && 'text-textItemBlur'
                  )}
                >
                  {action.icon}
                </span>
                {action.label}
              </button>
            ))}
          </div>,
          document.body
        )}
    </>
  );
};
const DebugJsonModal: FC<{ post: any }> = ({ post }) => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const { closeCurrent } = useModals();

  const copyPostId = useCallback(() => {
    copy(post.id);
    toaster.show(
      t('post_id_copied', 'Post ID copied to clipboard'),
      'success'
    );
    closeCurrent();
  }, [post, toaster, t, closeCurrent]);

  const copyJson = useCallback(async () => {
    try {
      const data = await (
        await fetch(`/posts/group/${post.group}/debug-export`)
      ).json();
      copy(JSON.stringify(data, null, 2));
      toaster.show(
        t('debug_json_copied', 'Debug JSON copied to clipboard'),
        'success'
      );
      closeCurrent();
    } catch {
      toaster.show(
        t('debug_json_copy_failed', 'Failed to copy debug data'),
        'warning'
      );
    }
  }, [fetch, post, toaster, t, closeCurrent]);

  return (
    <div className="flex flex-col gap-[16px] p-[16px]">
      <div className="text-textColor text-[14px]">
        {t('debug_choose_copy', 'Choose what you want to copy')}
      </div>
      <div className="flex gap-[10px]">
        <Button onClick={copyPostId}>
          {t('copy_post_id', 'Copy post id')}
        </Button>
        <Button secondary onClick={copyJson}>
          {t('copy_debug_json', 'Copy debug JSON')}
        </Button>
      </div>
    </div>
  );
};
const Repeats: FC<{ className?: string }> = ({ className }) => {
  const t = useT();
  return (
    <div
      className={clsx('shrink-0 text-textItemBlur', className)}
      data-tooltip-id="tooltip"
      data-tooltip-content={t('repeating_post', 'Repeating post')}
    >
      <RepeatIcon size={12} />
    </div>
  );
};
const ChangeTime = () => {
  const t = useT();
  return (
    <span
      className="flex"
      data-tooltip-id="tooltip"
      data-tooltip-content={t('change_time', 'Change time')}
    >
      <CalendarIcon />
    </span>
  );
};
const CopyDebug = () => {
  const t = useT();
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      data-tooltip-id="tooltip"
      data-tooltip-content={t('copy_debug_json', 'Copy debug JSON')}
    >
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
};
const Duplicate = () => {
  const t = useT();
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="15"
      height="15"
      viewBox="0 0 32 32"
      fill="none"
      data-tooltip-id="tooltip"
      data-tooltip-content={t('duplicate_post', 'Duplicate post')}
    >
      <path
        d="M27 5H9C8.46957 5 7.96086 5.21071 7.58579 5.58579C7.21071 5.96086 7 6.46957 7 7V9H5C4.46957 9 3.96086 9.21071 3.58579 9.58579C3.21071 9.96086 3 10.4696 3 11V25C3 25.5304 3.21071 26.0391 3.58579 26.4142C3.96086 26.7893 4.46957 27 5 27H23C23.5304 27 24.0391 26.7893 24.4142 26.4142C24.7893 26.0391 25 25.5304 25 25V23H27C27.5304 23 28.0391 22.7893 28.4142 22.4142C28.7893 22.0391 29 21.5304 29 21V7C29 6.46957 28.7893 5.96086 28.4142 5.58579C28.0391 5.21071 27.5304 5 27 5ZM23 11V13H5V11H23ZM23 25H5V15H23V25ZM27 21H25V11C25 10.4696 24.7893 9.96086 24.4142 9.58579C24.0391 9.21071 23.5304 9 23 9H9V7H27V21Z"
        fill="currentColor"
      />
    </svg>
  );
};
const Preview = () => {
  const t = useT();
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="15"
      height="15"
      viewBox="0 0 32 32"
      fill="none"
      data-tooltip-id="tooltip"
      data-tooltip-content={t('preview_post', 'Preview post')}
    >
      <path
        d="M30.9137 15.595C30.87 15.4963 29.8112 13.1475 27.4575 10.7937C24.3212 7.6575 20.36 6 16 6C11.64 6 7.67874 7.6575 4.54249 10.7937C2.18874 13.1475 1.12499 15.5 1.08624 15.595C1.02938 15.7229 1 15.8613 1 16.0012C1 16.1412 1.02938 16.2796 1.08624 16.4075C1.12999 16.5062 2.18874 18.8538 4.54249 21.2075C7.67874 24.3425 11.64 26 16 26C20.36 26 24.3212 24.3425 27.4575 21.2075C29.8112 18.8538 30.87 16.5062 30.9137 16.4075C30.9706 16.2796 31 16.1412 31 16.0012C31 15.8613 30.9706 15.7229 30.9137 15.595ZM16 24C12.1525 24 8.79124 22.6012 6.00874 19.8438C4.86704 18.7084 3.89572 17.4137 3.12499 16C3.89551 14.5862 4.86686 13.2915 6.00874 12.1562C8.79124 9.39875 12.1525 8 16 8C19.8475 8 23.2087 9.39875 25.9912 12.1562C27.1352 13.2912 28.1086 14.5859 28.8812 16C27.98 17.6825 24.0537 24 16 24ZM16 10C14.8133 10 13.6533 10.3519 12.6666 11.0112C11.6799 11.6705 10.9108 12.6075 10.4567 13.7039C10.0026 14.8003 9.88377 16.0067 10.1153 17.1705C10.3468 18.3344 10.9182 19.4035 11.7573 20.2426C12.5965 21.0818 13.6656 21.6532 14.8294 21.8847C15.9933 22.1162 17.1997 21.9974 18.2961 21.5433C19.3924 21.0892 20.3295 20.3201 20.9888 19.3334C21.6481 18.3467 22 17.1867 22 16C21.9983 14.4092 21.3657 12.884 20.2408 11.7592C19.1159 10.6343 17.5908 10.0017 16 10ZM16 20C15.2089 20 14.4355 19.7654 13.7777 19.3259C13.1199 18.8864 12.6072 18.2616 12.3045 17.5307C12.0017 16.7998 11.9225 15.9956 12.0768 15.2196C12.2312 14.4437 12.6122 13.731 13.1716 13.1716C13.731 12.6122 14.4437 12.2312 15.2196 12.0769C15.9956 11.9225 16.7998 12.0017 17.5307 12.3045C18.2616 12.6072 18.8863 13.1199 19.3259 13.7777C19.7654 14.4355 20 15.2089 20 16C20 17.0609 19.5786 18.0783 18.8284 18.8284C18.0783 19.5786 17.0609 20 16 20Z"
        fill="currentColor"
      />
    </svg>
  );
};
const OpenPost = () => {
  const t = useT();
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      data-tooltip-id="tooltip"
      data-tooltip-content={t('open_post', 'Open post')}
    >
      <path
        d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2Zm6.93 6h-2.95a15.65 15.65 0 0 0-1.38-3.56A8.03 8.03 0 0 1 18.93 8ZM12 4.04c.83 1.2 1.48 2.53 1.91 3.96h-3.82c.43-1.43 1.08-2.76 1.91-3.96ZM4.26 14C4.1 13.36 4 12.69 4 12s.1-1.36.26-2h3.38c-.08.66-.14 1.32-.14 2s.06 1.34.14 2H4.26Zm.82 2h2.95c.32 1.25.78 2.45 1.38 3.56A7.99 7.99 0 0 1 5.08 16Zm2.95-8H5.08a7.99 7.99 0 0 1 4.33-3.56A15.65 15.65 0 0 0 8.03 8ZM12 19.96c-.83-1.2-1.48-2.53-1.91-3.96h3.82c-.43 1.43-1.08 2.76-1.91 3.96ZM14.34 14H9.66c-.09-.66-.16-1.32-.16-2s.07-1.35.16-2h4.68c.09.65.16 1.32.16 2s-.07 1.34-.16 2Zm.25 5.56c.6-1.11 1.06-2.31 1.38-3.56h2.95a8.03 8.03 0 0 1-4.33 3.56ZM16.36 14c.08-.66.14-1.32.14-2s-.06-1.34-.14-2h3.38c.16.64.26 1.31.26 2s-.1 1.36-.26 2h-3.38Z"
        fill="currentColor"
      />
    </svg>
  );
};
export const Statistics = () => {
  const t = useT();
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="15"
      height="15"
      viewBox="0 0 32 32"
      fill="none"
      data-tooltip-id="tooltip"
      data-tooltip-content={t('post_statistics', 'Post statistics')}
    >
      <path
        d="M28 25H27V5C27 4.73478 26.8946 4.48043 26.7071 4.29289C26.5196 4.10536 26.2652 4 26 4H19C18.7348 4 18.4804 4.10536 18.2929 4.29289C18.1054 4.48043 18 4.73478 18 5V10H12C11.7348 10 11.4804 10.1054 11.2929 10.2929C11.1054 10.4804 11 10.7348 11 11V16H6C5.73478 16 5.48043 16.1054 5.29289 16.2929C5.10536 16.4804 5 16.7348 5 17V25H4C3.73478 25 3.48043 25.1054 3.29289 25.2929C3.10536 25.4804 3 25.7348 3 26C3 26.2652 3.10536 26.5196 3.29289 26.7071C3.48043 26.8946 3.73478 27 4 27H28C28.2652 27 28.5196 26.8946 28.7071 26.7071C28.8946 26.5196 29 26.2652 29 26C29 25.7348 28.8946 25.4804 28.7071 25.2929C28.5196 25.1054 28.2652 25 28 25ZM20 6H25V25H20V6ZM13 12H18V25H13V12ZM7 18H11V25H7V18Z"
        fill="currentColor"
      />
    </svg>
  );
};

export const DeletePost = () => {
  const t = useT();
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      data-tooltip-id="tooltip"
      data-tooltip-content={t('delete_post', 'Delete post')}
    >
      <path
        d="M15 10V18H9V10H15ZM14 4H9.9L8.9 5H6V7H18V5H15L14 4ZM17 8H7V18C7 19.1 7.9 20 9 20H15C16.1 20 17 19.1 17 18V8Z"
        fill="currentColor"
      />
    </svg>
  );
};

export const SetSelectionModal: FC<{
  sets: any[];
  onSelect: (set: any) => void;
  onContinueWithoutSet: () => void;
}> = ({ sets, onSelect, onContinueWithoutSet }) => {
  const t = useT();

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-[8px] max-h-[320px] overflow-y-auto scrollbar scrollbar-thumb-fifth scrollbar-track-newBgColor">
        {sets.map((set) => (
          <button
            key={set.id}
            type="button"
            onClick={() => onSelect(set)}
            className="shrink-0 min-h-[44px] px-[14px] py-[10px] text-start text-[14px] font-[500] break-words border border-btnBorder bg-btnSimple rounded-[10px] transition-colors hover:bg-btnHover"
          >
            {set.name}
          </button>
        ))}
      </div>

      <Button type="button" onClick={onContinueWithoutSet}>
        {t('start_empty_post', 'Start with an empty post')}
      </Button>
    </div>
  );
};
