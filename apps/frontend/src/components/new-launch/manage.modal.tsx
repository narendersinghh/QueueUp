'use client';

import { clickable } from '@gitroom/frontend/components/launches/helpers/clickable';
import React, {
  FC,
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AddEditModalProps } from '@gitroom/frontend/components/new-launch/add.edit.modal';
import clsx from 'clsx';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { PicksSocialsComponent } from '@gitroom/frontend/components/new-launch/picks.socials.component';
import { EditorWrapper } from '@gitroom/frontend/components/new-launch/editor';
import { SelectCurrent } from '@gitroom/frontend/components/new-launch/select.current';
import { PlatformIcon } from '@gitroom/frontend/components/ui/platform.icon.component';
import {
  Providers,
  ShowAllProviders,
} from '@gitroom/frontend/components/new-launch/providers/show.all.providers';
import { getProviderSettingsMeta } from '@gitroom/frontend/components/new-launch/providers/high.order.provider';
import { useExistingData } from '@gitroom/frontend/components/launches/helpers/use.existing.data';
import { useLaunchStore } from '@gitroom/frontend/components/new-launch/store';
import {
  DatePicker,
  DatePickerPanel,
} from '@gitroom/frontend/components/launches/helpers/date.picker';
import { useShallow } from 'zustand/react/shallow';
import { RepeatComponent } from '@gitroom/frontend/components/launches/repeat.component';
import {
  Check,
  TagsComponent,
} from '@gitroom/frontend/components/launches/tags.component';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { deleteDialog } from '@gitroom/react/helpers/delete.dialog';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { makeId } from '@gitroom/nestjs-libraries/services/make.is';
import {
  useAskBeforeClose,
  useModals,
} from '@gitroom/frontend/components/layout/new-modal';
import { capitalize, sortBy, uniqBy } from 'lodash';
import { SelectCustomer } from '@gitroom/frontend/components/launches/select.customer';
import { CopilotPopup } from '@copilotkit/react-ui';
import { DummyCodeComponent } from '@gitroom/frontend/components/new-launch/dummy.code.component';
import { CreationMethodBadge } from '@gitroom/frontend/components/launches/creation.method.badge';
import {
  SettingsOutlineIcon,
  ChevronDownIcon,
  CloseIcon,
  TrashIcon,
  DropdownArrowSmallIcon,
  PlusIcon,
  EyeIcon,
  TagIcon,
  RepeatIcon,
} from '@gitroom/frontend/components/ui/icons';
import {
  MobileTopBar,
  MobileTopBarAction,
} from '@gitroom/frontend/components/new-launch/mobile.top.bar';
import {
  BottomSheet,
  BottomSheetButton,
  BottomSheetHeader,
  BottomSheetRow,
} from '@gitroom/frontend/components/ui/bottom.sheet.component';
import { useHasScroll } from '@gitroom/frontend/components/ui/is.scroll.hook';
import { useShortlinkPreference } from '@gitroom/frontend/components/settings/shortlink-preference.component';
import dayjs from 'dayjs';
import { Button } from '@gitroom/react/form/button';
import SafeImage from '@gitroom/react/helpers/safe.image';
import { useClickOutside } from '@mantine/hooks';
import {
  MediaSettingsSection,
  useMediaSettingsValues,
} from '@gitroom/frontend/components/new-launch/media.settings.section';

// what closing the editor would lose
const editorValues = () => {
  const {
    global,
    internal,
    selectedIntegrations,
    date,
    channelDates,
    tags,
    repeater,
  } = useLaunchStore.getState();
  const values = (list: typeof global) =>
    list.map(({ content, delay, media }) => [
      content === '<p></p>' ? '' : content,
      delay,
      (media || []).map((p: any) => [
        p.path,
        p.alt || '',
        p.thumbnail || '',
        p.thumbnailTimestamp || 0,
      ]),
    ]);
  return JSON.stringify([
    values(global),
    internal.map((p) => [p.integration.id, values(p.integrationValue)]),
    selectedIntegrations.map((p) => p.integration.id).sort(),
    date,
    channelDates,
    tags,
    repeater,
  ]);
};

export const ManageModal: FC<AddEditModalProps> = (props) => {
  const t = useT();
  const fetch = useFetch();
  const ref = useRef(null);
  const existingData = useExistingData();
  const [loading, setLoading] = useState(false);
  const toaster = useToaster();
  const modal = useModals();
  const [showSettings, setShowSettings] = useState(false);
  // a selected channel's settings have a location field (data-setting): the
  // "Add location" shortcut opens the settings at it
  const [hasLocation, setHasLocation] = useState(false);
  // the post before the first click or key in the editor, what was filled in
  // when it opened is not a change
  const untouched = useRef<string>(undefined);
  const settingsTouched = useRef(false);
  const keepUntouched = useCallback(() => {
    untouched.current ??= editorValues();
  }, []);
  useEffect(() => {
    const settings = document.getElementById('social-settings');
    if (!settings) {
      return;
    }
    const check = () =>
      setHasLocation(!!settings.querySelector('[data-setting="location"]'));
    check();
    const observer = new MutationObserver(check);
    observer.observe(settings, { childList: true, subtree: true });
    // the forms of the channels are put in here from outside of this component
    const touched = () => {
      settingsTouched.current = true;
    };
    settings.addEventListener('input', touched);
    settings.addEventListener('click', touched);
    return () => {
      observer.disconnect();
      settings.removeEventListener('input', touched);
      settings.removeEventListener('click', touched);
    };
  }, []);
  const [mobileTab, setMobileTab] = useState<'edit' | 'preview'>('edit');
  const [mobileSheet, setMobileSheet] = useState<
    'channels' | 'settings' | 'tags' | 'repeat' | 'date' | null
  >(null);
  const [showPostNow, setShowPostNow] = useState(false);
  const postNowRef = useClickOutside<HTMLDivElement>(() => {
    setShowPostNow(false);
  });
  const { data: shortlinkPreferenceData } = useShortlinkPreference();

  const { addEditSets, mutate, customClose, dummy } = props;

  const {
    selectedIntegrations,
    hide,
    date,
    setDate,
    repeater,
    setRepeater,
    tags,
    setTags,
    integrations,
    setSelectedIntegrations,
    locked,
    current,
    activateExitButton,
    setHide,
    channelDates,
    setChannelDate,
  } = useLaunchStore(
    useShallow((state) => ({
      hide: state.hide,
      setHide: state.setHide,
      date: state.date,
      setDate: state.setDate,
      channelDates: state.channelDates,
      setChannelDate: state.setChannelDate,
      current: state.current,
      repeater: state.repeater,
      setRepeater: state.setRepeater,
      tags: state.tags,
      setTags: state.setTags,
      selectedIntegrations: state.selectedIntegrations,
      integrations: state.integrations,
      setSelectedIntegrations: state.setSelectedIntegrations,
      locked: state.locked,
      activateExitButton: state.activateExitButton,
    }))
  );
  const openLocation = useCallback(() => {
    setShowSettings(true);
    // once the panel is shown
    setTimeout(() => {
      const settings = document.getElementById('social-settings');
      (
        settings?.querySelector(
          `[data-id="${current}"] [data-setting="location"]`
        ) || settings?.querySelector('[data-setting="location"]')
      )?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 50);
  }, [current]);
  // the other channels of an existing post show and move only their own date
  const channelDate = channelDates[current];
  const pickerDate = channelDate || date;
  const setPickerDate = useCallback(
    (newDate: dayjs.Dayjs) => {
      if (channelDate) {
        return setChannelDate(current, newDate);
      }

      setDate(newDate);
    },
    [channelDate, current]
  );

  // the date sheet applies its changes only on save
  const [dateDraft, setDateDraft] = useState(date);

  // the channels the post already has, each with its own post, in the order
  // of the channels at the top of the editor
  const existingPosts = sortBy(
    [existingData, ...(existingData.siblings || [])],
    (p) => integrations.findIndex((i) => i.id === p.integration)
  );
  // the channel in view, or the one that was opened
  const channel =
    existingPosts.find((p) => p.integration === current) || existingData;
  // the date of the channel already passed
  const passed = (p: (typeof existingPosts)[number]) =>
    dayjs().isAfter((channelDates[p.integration] || date).utc());
  // the channel is scheduled and still waits for the date it was saved with
  const waiting = (p: (typeof existingPosts)[number]) =>
    p.posts?.[0]?.state === 'QUEUE' &&
    dayjs().isBefore(dayjs.utc(p.posts[0].publishDate));
  // a channel of the post as the channels dialogs list it
  const channelRow = (p: (typeof existingPosts)[number]) => {
    const integration = integrations.find((i) => i.id === p.integration);
    const state = p.posts?.[0]?.state;
    return {
      id: p.integration,
      name: integration?.name,
      picture: integration?.picture,
      identifier: integration?.identifier,
      status:
        state === 'PUBLISHED'
          ? t('published', 'Published')
          : state === 'ERROR'
          ? t('channel_failed', 'Failed')
          : state === 'DRAFT'
          ? t('draft', 'Draft')
          : passed(p) && !waiting(p)
          ? t('channel_posting_now', 'Posting now')
          : t('scheduled', 'Scheduled'),
    };
  };

  useEffect(() => {
    if (hide) {
      setHide(false);
    }
  }, [hide]);

  const currentIntegrationText = useMemo(() => {
    if (current === 'global') {
      return (
        <div className="flex items-center gap-[10px]">
          <div className="mobile:hidden text-textItemBlur">
            <SettingsOutlineIcon size={18} />
          </div>
          <div>{t('settings', 'Settings')}</div>
        </div>
      );
    }

    const currentIntegration = integrations.find((p) => p.id === current)!;

    return (
      <div className="flex items-center gap-[10px]">
        <div className="mobile:hidden flex items-center">
          <PlatformIcon
            identifier={currentIntegration.identifier}
            size={20}
            iconClassName="w-[20px] h-[20px] rounded-[4px]"
          />
        </div>
        <div>
          {currentIntegration.name} {t('channel_settings', 'Settings')}
        </div>
      </div>
    );
  }, [current]);

  // the client is picked first: only its channels are offered, and channels
  // of other clients are unselected ('' = all clients)
  const [customer, setCustomer] = useState('');
  const changeCustomer = useCallback(
    (value: string) => {
      setCustomer(value);
      if (!value) {
        return;
      }
      setSelectedIntegrations(
        selectedIntegrations
          .filter((p) => p.integration?.customer?.id === value)
          .map((p) => ({
            settings: p.settings,
            selectedIntegrations: p.integration,
          }))
      );
    },
    [selectedIntegrations]
  );

  const unsaved = useCallback(
    () =>
      !!props.unsaved ||
      settingsTouched.current ||
      (!!untouched.current && untouched.current !== editorValues()),
    [props.unsaved]
  );
  // Escape
  useAskBeforeClose(unsaved);

  const askClose = useCallback(async () => {
    if (!activateExitButton || dummy) {
      return;
    }

    if (
      !unsaved() ||
      (await deleteDialog(
        t(
          'close_editor_question',
          'Changes you did not save will be lost.'
        ),
        t('close_without_saving', 'Close without saving'),
        t('close_editor_title', 'Close the post?'),
        t('keep_editing', 'Keep editing'),
        true
      ))
    ) {
      if (customClose) {
        customClose();
        return;
      }
      modal.closeAll();
    }
  }, [activateExitButton, dummy, unsaved, customClose, t]);

  const deletePost = useCallback(async () => {
    const deleteGroup = (group: string) =>
      fetch(`/posts/${group}`, {
        method: 'DELETE',
      })
        .then((response) => response.ok)
        .catch(() => false);
    const deleteFailed = () => {
      setLoading(false);
      toaster.show(
        t('post_delete_failed', 'Could not delete the post'),
        'warning'
      );
    };

    setLoading(true);
    if (existingData.siblings?.length) {
      const hasPublished = existingPosts.some(
        (p) => p.posts?.[0]?.state === 'PUBLISHED'
      );
      const groups = await new Promise<string[]>((resolve) => {
        modal.openModal({
          id: 'delete-post-channels',
          title: t('delete_post', 'Delete Post'),
          onClose: () => resolve([]),
          children: (
            <ChannelsChecklist
              description={
                <>
                  {t(
                    'delete_post_choose_channels',
                    'Choose the channels to delete it from.'
                  )}
                  {hasPublished && (
                    <div className="mt-[10px] text-[14px]">
                      {t(
                        'delete_published_post_note',
                        'A published post is removed from QueueUp only and stays live where it was published.'
                      )}
                    </div>
                  )}
                </>
              }
              channels={existingPosts.map((p) => ({
                ...channelRow(p),
                checked: true,
              }))}
              needsChannel={true}
              confirmLabel={(ids) =>
                !ids.length
                  ? t('delete_post', 'Delete Post')
                  : ids.length === 1
                  ? t('delete_from_one_channel', 'Delete from 1 channel')
                  : t(
                      'delete_from_channels',
                      'Delete from {{channels}} channels',
                      { channels: ids.length }
                    )
              }
              onConfirm={(ids) => {
                modal.closeById('delete-post-channels');
                resolve(
                  existingPosts
                    .filter((p) => ids.includes(p.integration))
                    .map((p) => p.group!)
                );
              }}
            />
          ),
        });
      });

      if (!groups.length) {
        setLoading(false);
        return;
      }

      const deleted = await Promise.all(groups.map(deleteGroup));
      mutate();
      if (deleted.includes(false)) {
        deleteFailed();
        return;
      }
      modal.closeAll();
      return;
    }

    if (
      !(await deleteDialog(
        t(
          'are_you_sure_you_want_to_delete_post',
          'Are you sure you want to delete this post?'
        ) +
          (existingData.posts?.[0]?.state === 'PUBLISHED'
            ? ` ${t(
                'delete_this_published_post_note',
                'It is removed from QueueUp only and stays live where it was published.'
              )}`
            : ''),
        t('yes_delete_it', 'Yes, delete it!'),
        undefined,
        undefined,
        true
      ))
    ) {
      setLoading(false);
      return;
    }
    if (!(await deleteGroup(existingData.group!))) {
      deleteFailed();
      return;
    }
    mutate();
    modal.closeAll();
    return;
  }, [existingData, mutate, modal, integrations, date, channelDates]);

  const save = useCallback(
    (type: 'draft' | 'now' | 'schedule' | 'update') => async () => {
      let republish = false;
      // the channels saved as another type, the rest are saved as `type`
      const saveAs: Record<string, 'draft' | 'schedule' | 'update'> = {};
      const saveTypeOf = (id: string) => saveAs[id] || type;
      // the channels that already went out, or are scheduled to a date that
      // passed
      const published = existingPosts.filter(
        (p) =>
          p.posts?.[0]?.state === 'PUBLISHED' ||
          (p.posts?.[0]?.state === 'QUEUE' &&
            dayjs().isAfter((channelDates[p.integration] || date).utc()))
      );

      // the save that leaves a channel in its state
      const asItIs = (p: (typeof existingPosts)[number]) =>
        p.posts?.[0]?.state === 'DRAFT'
          ? 'draft'
          : p.posts?.[0]?.state === 'QUEUE' && !published.includes(p)
          ? 'schedule'
          : 'update';

      const isRecurring =
        !!repeater || !!existingData?.posts?.[0]?.intervalInDays;

      // a post with other channels asks which of them the save applies to
      if (existingData.siblings?.length && type !== 'update') {
        // the opened channel is a draft, the save schedules it
        const scheduling = existingData?.posts?.[0]?.state === 'DRAFT';
        const rows = existingPosts.map((p) => {
          const state = p.posts?.[0]?.state;
          // the save leaves the channel in its state
          const same = asItIs(p) === type;
          // the channel went out, or is going out right now
          const out = published.includes(p) && !waiting(p);
          // a channel that went out goes out again
          const again = type !== 'draft' && out;
          // a channel whose date already passed goes out right away
          const late = type === 'schedule' && !out && passed(p);
          // a published channel stays published on a draft
          const locked = same || (type === 'draft' && state === 'PUBLISHED');
          return {
            ...channelRow(p),
            // a channel with nothing to choose says what it stays
            ...(locked
              ? {
                  status:
                    state === 'PUBLISHED'
                      ? t('channel_stays_published', 'Stays published')
                      : state === 'DRAFT'
                      ? t('channel_stays_draft', 'Stays a draft')
                      : t('channel_stays_scheduled', 'Stays scheduled'),
                }
              : {}),
            locked,
            // a channel that would go out right away starts ticked only when
            // it failed, or is the draft in view
            checked:
              same ||
              (!out &&
                (!late ||
                  state === 'ERROR' ||
                  (state === 'DRAFT' && p === channel))),
            effect:
              again && type === 'schedule' && state === 'PUBLISHED' && passed(p)
                ? {
                    ticked: t(
                      'channel_will_post_again_now',
                      'will be posted again now'
                    ),
                    unticked: t(
                      'channel_tick_to_post_again_now',
                      'tick to post it again now'
                    ),
                  }
                : again
                ? {
                    ticked: t(
                      'channel_will_post_again',
                      'will be posted again'
                    ),
                    unticked: t(
                      'channel_tick_to_post_again',
                      'tick to post it again'
                    ),
                  }
                : late
                ? {
                    ticked: t('channel_will_post_now', 'will be posted now'),
                    unticked: t(
                      'channel_tick_to_post_now',
                      'tick to post it now'
                    ),
                  }
                : undefined,
          };
        });

        // the channels saved as `type`, the others keep their state
        let ticked = rows.filter((p) => p.checked).map((p) => p.id);

        // nothing to ask when the save leaves no channel to choose
        if (rows.some((p) => !p.locked)) {
          const answer = await new Promise<string[] | undefined>((resolve) => {
            modal.openModal({
              id: 'change-post-channels',
              title:
                type === 'draft'
                  ? t('save_as_draft', 'Save as Draft')
                  : type === 'now'
                  ? t('post_now', 'Post Now')
                  : scheduling
                  ? t('schedule', 'Schedule')
                  : t('update', 'Update'),
              onClose: () => resolve(undefined),
              children: (
                <ChannelsChecklist
                  description={
                    <>
                      {type === 'draft'
                        ? t(
                            'draft_post_choose_channels',
                            'Choose the channels to move to drafts.'
                          )
                        : type === 'now'
                        ? t(
                            'post_now_choose_channels',
                            'Choose the channels to post now.'
                          )
                        : scheduling
                        ? t(
                            'schedule_post_choose_channels',
                            'Choose the channels to schedule.'
                          )
                        : t(
                            'update_post_choose_channels',
                            'Choose the channels to post or reschedule.'
                          )}
                      <div className="mt-[10px] text-[14px]">
                        {t(
                          'unticked_channels_saved_note',
                          'Unticked channels keep their status, but your edits are still saved to them.'
                        )}
                      </div>
                      {isRecurring &&
                        type !== 'draft' &&
                        !!published.length && (
                          <div className="mt-[10px] text-[14px]">
                            {t(
                              'republish_recurring_note',
                              'This is a recurring post: your changes apply to all future recurrences starting now.'
                            )}
                          </div>
                        )}
                    </>
                  }
                  channels={rows}
                  confirmLabel={(ids) => {
                    // the ticked channels the save moves to another state
                    const moving = existingPosts.filter(
                      (p) => ids.includes(p.integration) && asItIs(p) !== type
                    );
                    if (!moving.length) {
                      return t(
                        'just_update_post_details',
                        'Just update the post details'
                      );
                    }
                    if (type === 'draft') {
                      return t('save_as_draft', 'Save as Draft');
                    }
                    // channels whose date already passed are posted now
                    const now = type === 'now' || moving.every(passed);
                    if (type === 'now' || scheduling) {
                      return now
                        ? t('post_now', 'Post Now')
                        : t('schedule', 'Schedule');
                    }
                    return now
                      ? t('update_and_post_now', 'Update and post now')
                      : t('update_and_reschedule', 'Update and reschedule');
                  }}
                  onConfirm={(ids) => {
                    modal.closeById('change-post-channels');
                    resolve(ids);
                  }}
                />
              ),
            });
          });

          if (!answer) {
            return;
          }

          ticked = answer;
        }

        for (const p of existingPosts) {
          if (!ticked.includes(p.integration)) {
            saveAs[p.integration] = asItIs(p);
          }
        }

        republish =
          type !== 'draft' &&
          published.some((p) => ticked.includes(p.integration));
      }

      // the single channel that would go out again, or right away
      const republishing = existingData.siblings?.length ? [] : published;

      if ((type === 'now' || type === 'schedule') && republishing.length) {
        // the post still waits for its saved date, only the editor's date passed
        const waits = republishing.every(waiting);
        const channels = republishing
          .map(
            (p) =>
              `${integrations.find((i) => i.id === p.integration)?.name} ${t(
                'republish_at',
                'at'
              )} ${(channelDates[p.integration] || date).format(
                'DD/MM/YYYY HH:mm'
              )}`
          )
          .join(', ');
        // it closes on a choice, so a save that then fails its checks shows
        // the channel to fix
        const whatToDo = await new Promise((resolve) => {
          modal.openModal({
            id: 'republish-post',
            title: t('what_do_you_want_to_do', 'What do you want to do?'),
            onClose: () => resolve(undefined),
            children: (
              <div className="flex flex-col">
                <div className="text-[20px] mb-[20px]">
                  {waits ? (
                    t(
                      'post_date_passed_post_now_warning',
                      'The date of this post already passed, so it will be posted now.'
                    )
                  ) : (
                    <>
                      {t(
                        'post_already_published_republish_warning',
                        'This post was already published. Republishing will publish it again to'
                      )}{' '}
                      {channels}.
                    </>
                  )}
                  {isRecurring && (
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
                        modal.closeById('republish-post');
                        resolve('update');
                      }}
                    >
                      {t(
                        'just_update_post_details',
                        'Just update the post details'
                      )}
                    </Button>
                  </div>
                  <div className="flex-1 flex">
                    <Button
                      type="button"
                      className="flex-1"
                      onClick={() => {
                        modal.closeById('republish-post');
                        resolve('republish');
                      }}
                    >
                      {waits
                        ? t('post_now', 'Post Now')
                        : t('republish_the_post', 'Republish the post')}
                    </Button>
                  </div>
                </div>
              </div>
            ),
          });
        });

        if (!whatToDo) {
          return;
        }

        if (whatToDo === 'update') {
          for (const p of republishing) {
            saveAs[p.integration] = 'update';
          }
        }

        if (whatToDo === 'republish') {
          republish = true;
        }
      }

      // a draft, a failed or a new post whose date already passed goes out
      // right away
      if (
        type === 'schedule' &&
        !dummy &&
        !existingData.siblings?.length &&
        !republishing.length &&
        dayjs().isAfter(date.utc()) &&
        !(await deleteDialog(
          t(
            'post_date_passed_post_now_warning',
            'The date of this post already passed, so it will be posted now.'
          ),
          t('post_now', 'Post Now'),
          t('date_passed_title', 'Post it now?'),
          t('change_the_date', 'Change the date')
        ))
      ) {
        return;
      }

      setLoading(true);

      // Pull the local values to build the payload, but rely on the server
      // (`/posts/valid`) for the actual validation — checkValidity now lives
      // server-side so it can't be bypassed.
      const allValues = await ref.current.getAllValues();

      const integrationById = (id: string) =>
        selectedIntegrations.find((p) => p.integration.id === id);

      const group = existingData.group || makeId(10);

      const posts = allValues.map((post: any) => {
        // the automation is saved on the post, not with its settings
        const { automationId, ...settings } = post.settings || {};
        return {
          integration: {
            id: post.id,
          },
          // every channel of an existing post updates its own post
          group:
            existingPosts.find((p) => p.integration === post.id)?.group ||
            group,
          ...(channelDates[post.id]
            ? {
                date: channelDates[post.id].utc().format('YYYY-MM-DDTHH:mm:ss'),
              }
            : {}),
          automationId: automationId || '',
          settings,
          value: post.values.map((value: any) => ({
            ...(value.id ? { id: value.id } : {}),
            content: value.content,
            delay: value.delay || 0,
            image:
              (value?.media || []).map(
                ({ id, path, alt, thumbnail, thumbnailTimestamp }: any) => ({
                  id,
                  path,
                  alt,
                  thumbnail,
                  thumbnailTimestamp,
                })
              ) || [],
          })),
        };
      });

      // the platform refuses every post until credits are added
      const noCredits = uniqBy(
        selectedIntegrations
          .map((p) => p.integration)
          .filter(
            (p) =>
              p.outOfCredits && ['schedule', 'now'].includes(saveTypeOf(p.id))
          ),
        'identifier'
      );
      if (
        !dummy &&
        noCredits.length &&
        !(await deleteDialog(
          `${noCredits
            .map((p) => capitalize(p.identifier.replace(/[-_]/g, ' ')))
            .join(', ')} ${t(
            'no_credits_question',
            'has no credits left on this server. The post will fail unless the admin adds credits before it goes out.'
          )}`,
          t('schedule_anyway', 'Save it anyway'),
          t('no_credits_title', 'No credits left'),
          undefined,
          true
        ))
      ) {
        setLoading(false);
        return;
      }

      if (!dummy) {
        const validResponse = await fetch('/posts/valid', {
          method: 'POST',
          body: JSON.stringify({ type, posts }),
        });

        if (!validResponse.ok) {
          if (validResponse.status !== 402) {
            const { message } = await validResponse.json().catch(() => ({}));
            toaster.show(
              typeof message === 'string'
                ? message
                : t('post_save_failed', 'Could not save the post'),
              'warning'
            );
          }
          setLoading(false);
          return;
        }

        const checkAllValid = await validResponse.json();

        const focus = (id: string, where: 'fix' | 'preview') => {
          integrationById(id)?.ref?.current?.[where]?.();
        };

        const notEnoughChars = checkAllValid.filter((p: any) => p.emptyContent);

        for (const item of notEnoughChars) {
          toaster.show(
            `${capitalize(item.identifier.split('-')[0])} (${item.name}):` +
              ' ' +
              t(
                'post_needs_content_or_image',
                'Your post should have at least one character or one image.'
              ),
            'warning'
          );
          setLoading(false);
          focus(item.id, 'preview');
          return;
        }

        // a channel saved as a draft gets these checks once it's scheduled
        const notDrafts = checkAllValid.filter(
          (p: any) => saveTypeOf(p.id) !== 'draft'
        );

        for (const item of notDrafts) {
          if (item.valid === false) {
            toaster.show(
              `${capitalize(item.identifier.split('-')[0])} (${item.name}): ${
                item.settingsError ||
                t('please_fix_your_settings', 'Please fix your settings')
              }`,
              'warning'
            );
            focus(item.id, 'fix');
            setLoading(false);
            setShowSettings(true);
            return;
          }

          if (item.errors !== true) {
            toaster.show(
              `${capitalize(item.identifier.split('-')[0])} (${item.name}): ${
                item.errors
              }`,
              'warning'
            );
            focus(item.id, 'preview');
            setLoading(false);
            setShowSettings(false);
            return;
          }

          if (item.tooLong) {
            toaster.show(
              `${item.name} (${item.identifier}) ${t(
                'post_is_too_long',
                'post is too long, please fix it'
              )}`,
              'warning'
            );
            focus(item.id, 'preview');
            setLoading(false);
            return;
          }
        }
      }

      const shortlinkPreference = shortlinkPreferenceData?.shortlink || 'ASK';

      let shortLink = false;

      if (!dummy && shortlinkPreference !== 'NO') {
        const shortLinkUrl = await (
          await fetch('/posts/should-shortlink', {
            method: 'POST',
            body: JSON.stringify({
              messages: allValues
                // platforms that remove links won't keep shortlinks either
                .filter(
                  (p: any) => !integrationById(p.id)?.integration?.stripLinks
                )
                .flatMap((p: any) => p.values.flatMap((a: any) => a.content)),
            }),
          })
        ).json();

        if (shortLinkUrl.ask) {
          if (shortlinkPreference === 'YES') {
            // Automatically shortlink without asking
            shortLink = true;
          } else {
            // ASK: Show the dialog
            shortLink = await deleteDialog(
              t(
                'shortlink_urls_question',
                'Do you want to shortlink the URLs? it will let you get statistics over clicks'
              ),
              t('yes_shortlink_it', 'Yes, shortlink it!'),
              undefined,
              t('no_original_urls', 'No, original URLs')
            );
          }
        }
      }

      const data = {
        type,
        ...(republish ? { republish } : {}),
        ...(repeater ? { inter: repeater } : {}),
        tags,
        shortLink,
        date: date.utc().format('YYYY-MM-DDTHH:mm:ss'),
        posts,
      };

      if (dummy) {
        modal.openModal({
          title: '',
          children: <DummyCodeComponent code={data} />,
          classNames: {
            modal: 'w-[100%] bg-transparent text-textColor',
          },
          size: '100%',
          withCloseButton: false,
          closeOnEscape: true,
          closeOnClickOutside: true,
        });

        setLoading(false);
      }

      if (!dummy) {
        let savedPost = '';
        if (addEditSets) {
          addEditSets(data);
          setLoading(false);
        } else {
          // every type of save is its own request, the drafts last, since a
          // draft save skips the checks the others still run
          let saved = false;
          for (const requestType of ['update', 'schedule', 'now', 'draft']) {
            const request = {
              type: requestType,
              posts: posts.filter(
                (p: any) => saveTypeOf(p.integration.id) === requestType
              ),
            };
            if (!request.posts.length) {
              continue;
            }

            const response = await fetch('/posts', {
              method: 'POST',
              body: JSON.stringify({ ...data, ...request }),
            });

            if (!response.ok) {
              if (response.status !== 402) {
                const { message } = await response.json().catch(() => ({}));
                toaster.show(
                  typeof message === 'string'
                    ? message
                    : t('post_save_failed', 'Could not save the post'),
                  'warning'
                );
              }
              // the channels saved before the failure show in the calendar
              if (saved) {
                mutate();
              }
              setLoading(false);
              return;
            }
            saved = true;
            savedPost =
              (await response.json().catch(() => []))?.[0]?.postId || savedPost;
          }
        }

        if (!addEditSets) {
          mutate();
          props.onSaved?.(savedPost, type);
          toaster.show(
            !existingData.integration
              ? t('added_successfully', 'Added successfully')
              : t('updated_successfully', 'Updated successfully')
          );
        }
        if (customClose) {
          setTimeout(() => {
            customClose();
          }, 2000);
        }

        if (!addEditSets) {
          modal.closeAll();
        }
      }
    },
    [
      ref,
      repeater,
      tags,
      date,
      channelDates,
      current,
      integrations,
      selectedIntegrations,
      addEditSets,
      dummy,
      shortlinkPreferenceData,
    ]
  );

  // a lost connection must not leave the editor loading forever
  const schedule = useCallback(
    (type: 'draft' | 'now' | 'schedule' | 'update') => async () => {
      try {
        await save(type)();
      } catch (err) {
        toaster.show(
          t('post_save_failed', 'Could not save the post'),
          'warning'
        );
        setLoading(false);
      }
    },
    [save, t]
  );

  const scheduleLabel = dummy
    ? t('create_output', 'Create output')
    : !existingData?.integration
    ? t('add_to_calendar', 'Add to calendar')
    : existingData?.posts?.[0]?.state === 'DRAFT'
    ? t('schedule', 'Schedule')
    : t('update', 'Update');

  const mobileActions: MobileTopBarAction[] = addEditSets
    ? [
        {
          label: t('save_set', 'Save template'),
          variant: 'primary',
          onClick: schedule('draft'),
        },
      ]
    : [
        {
          label: scheduleLabel,
          variant: 'primary',
          onClick: schedule('schedule'),
        },
        ...(!dummy
          ? [
              {
                label: t('post_now', 'Post Now'),
                variant: 'secondary' as const,
                onClick: schedule('now'),
              },
            ]
          : []),
        {
          label: t('save_as_draft', 'Save as Draft'),
          variant: 'tertiary',
          onClick: schedule('draft'),
        },
      ];

  // the settings sheet links to the channel settings only when there are any
  const hasChannelSettings = useMemo(() => {
    const identifiers =
      current === 'global'
        ? selectedIntegrations.map((p) => p.integration.identifier)
        : [integrations.find((p) => p.id === current)?.identifier];

    return identifiers.some(
      (identifier) =>
        !!getProviderSettingsMeta(
          Providers.find((p) => p.identifier === identifier)?.component
        )?.SettingsComponent
    );
  }, [current, selectedIntegrations, integrations]);

  const mediaSettingsValues = useMediaSettingsValues();
  const hasMediaSettings = mediaSettingsValues.some((p) => p.media?.length);

  // on phones, the settings, tags, repeat and delete live in a settings sheet
  const settingsButton = !dummy && (
    <div
      onClick={() => setMobileSheet('settings')}
      className="hidden mobile:flex shrink-0 w-[32px] h-[44px] justify-end items-center cursor-pointer text-[#A3A3A3]"
    >
      <SettingsOutlineIcon />
    </div>
  );

  // phones have no room for the preview column, it replaces the editor instead
  const previewButton = (
    <div
      onClick={() => setMobileTab(mobileTab === 'preview' ? 'edit' : 'preview')}
      className={clsx(
        'hidden mobile:flex shrink-0 w-[32px] h-[44px] justify-end items-center cursor-pointer',
        mobileTab === 'preview' ? 'text-newTableTextFocused' : 'text-[#A3A3A3]'
      )}
    >
      <EyeIcon />
    </div>
  );

  return (
    <div
      onPointerDownCapture={keepUntouched}
      onKeyDownCapture={keepUntouched}
      onDragEnterCapture={keepUntouched}
      className="w-full h-full flex-1 p-[40px] mobile:p-0 mobile:h-auto mobile:min-h-full flex relative"
    >
      <div className="flex flex-1 min-w-0 bg-newBgColorInner rounded-[16px] mobile:rounded-none flex-col">
        <MobileTopBar
          onBack={askClose}
          actions={mobileActions}
          disabled={selectedIntegrations.length === 0 || loading || locked}
          loading={loading}
        >
          {/* a template has no date or repeat, each post made from it does */}
          {!addEditSets && (
            <DatePicker
              onChange={setPickerDate}
              date={pickerDate}
              onOpen={() => {
                setDateDraft(pickerDate);
                setMobileSheet('date');
              }}
            />
          )}
        </MobileTopBar>
        <div className="flex-1 flex mobile:contents">
          <div
            className={clsx(
              'flex flex-col flex-1 min-w-0 border-e border-newBorder mobile:border-e-0',
              mobileTab === 'preview' && 'mobile:flex-none'
            )}
          >
            <div className="bg-newBgColor h-[65px] rounded-s-[16px] !rounded-b-[0] mobile:hidden flex items-center gap-[12px] px-[20px] font-heading text-[18px] font-[600]">
              {addEditSets
                ? t('post_template', 'Post template')
                : existingData?.group
                ? t('edit_post_title', 'Edit Post')
                : t('create_post_title', 'Create Post')}
              <CreationMethodBadge
                creationMethod={existingData?.posts?.[0]?.creationMethod}
                size="sm"
              />
            </div>
            <div className="flex-1 flex flex-col gap-[16px]">
              <div
                className={clsx(
                  // mobile:flex wins over hidden, the settings sheet opens above the editor on phones
                  'flex-1 relative mobile:flex mobile:flex-col',
                  showSettings && 'hidden'
                )}
              >
                <div
                  id="social-content"
                  className="gap-[32px] mobile:gap-[16px] flex flex-col pe-[8px] pt-[20px] ps-[20px] mobile:px-[16px] mobile:pt-[12px] mobile:static mobile:flex-1 absolute top-0 left-0 w-full h-full mobile:h-auto overflow-x-hidden overflow-y-scroll mobile:overflow-y-visible scrollbar scrollbar-thumb-newColColor scrollbar-track-newBgColorInner"
                >
                  <div
                    className={clsx(
                      'flex w-full',
                      !existingData.integration && 'mobile:hidden'
                    )}
                  >
                    {/* an existing post keeps its channels */}
                    {!dummy && !existingData.integration && (
                      <div className="mobile:hidden empty:hidden pe-[12px] me-[12px] border-e border-newBorder self-start">
                        <SelectCustomer
                          onChange={changeCustomer}
                          integrations={integrations}
                          customer={customer}
                          allowAll={true}
                        />
                      </div>
                    )}
                    <div className="flex flex-1 flex-col gap-[8px]">
                      {!existingData.integration && (
                        <div className="mobile:hidden text-[13px] font-[600] text-textItemBlur">
                          {t('where_to_post', 'Where should it be posted?')}
                        </div>
                      )}
                      <PicksSocialsComponent
                        toolTip={true}
                        customer={customer}
                      />
                    </div>
                    {!!existingData.integration && (
                      <>
                        <div className="hidden mobile:flex items-center">
                          <CreationMethodBadge
                            creationMethod={
                              existingData?.posts?.[0]?.creationMethod
                            }
                            size="sm"
                          />
                        </div>
                        {previewButton}
                        {settingsButton}
                      </>
                    )}
                  </div>
                  <div className="flex flex-1 gap-[6px] mobile:gap-[16px] flex-col">
                    <div className="flex gap-[8px] mobile:items-center mobile:gap-[4px]">
                      <div className="flex-1 mobile:flex-initial min-w-0">
                        {(!existingData.integration ||
                          !!existingData.siblings?.length) && <SelectCurrent />}
                      </div>
                      {hasLocation && !locked && (
                        <button
                          type="button"
                          onClick={openLocation}
                          className="mobile:hidden self-start shrink-0 h-[32px] px-[10px] rounded-[8px] border border-btnBorder bg-btnSimple hover:bg-btnHover text-[13px] font-[500] text-newTextColor flex items-center gap-[6px] transition-colors"
                        >
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                            className="text-textItemBlur"
                          >
                            <path d="M12 21s-7-6.1-7-11.5a7 7 0 0 1 14 0C19 14.9 12 21 12 21Z" />
                            <circle cx="12" cy="9.5" r="2.5" />
                          </svg>
                          {t('add_location', 'Add location')}
                        </button>
                      )}
                      {!existingData.integration && (
                        <>
                          <div
                            onClick={() => setMobileSheet('channels')}
                            className="hidden mobile:flex shrink-0 w-[44px] h-[44px] rounded-[8px] border border-btnBorder bg-btnSimple justify-center items-center cursor-pointer"
                          >
                            <PlusIcon size={24} />
                          </div>
                          <div className="hidden mobile:block flex-1" />
                          {previewButton}
                          {settingsButton}
                        </>
                      )}
                    </div>
                    <div
                      className={clsx(
                        'flex-1 flex',
                        mobileTab === 'preview' && 'mobile:hidden'
                      )}
                    >
                      {!hide && <EditorWrapper totalPosts={1} value="" />}
                    </div>
                    <div
                      id="social-empty"
                      className={clsx(
                        'pb-[16px] mobile:pb-0'
                        // current !== 'global' && 'hidden'
                      )}
                    />
                  </div>
                </div>
              </div>
              {/* on phones the settings open as a bottom sheet */}
              <div
                className={clsx('contents', !showSettings && 'mobile:hidden')}
              >
                {showSettings && (
                  <div
                    onClick={() => setShowSettings(false)}
                    className="hidden mobile:block fixed inset-0 z-[599] bg-popup backdrop-blur-[8px] animate-fadeIn touch-none"
                  />
                )}
                <div
                  id="wrapper-settings"
                  className={clsx(
                    'pb-[20px] px-[20px] select-none',
                    showSettings &&
                      'flex-1 flex pt-[20px] mobile:fixed mobile:inset-x-0 mobile:bottom-0 mobile:z-[600] mobile:max-h-[90%] mobile:p-0',
                    current === 'global' && !hasMediaSettings && 'hidden'
                  )}
                >
                  <div className="flex-1 flex flex-col rounded-[12px] gap-[12px] overflow-hidden bg-newSettings mobile:rounded-none mobile:rounded-t-[24px] mobile:gap-0 mobile:pt-[8px] mobile:pb-[24px] mobile:bg-newBgColorInner mobile:animate-fade">
                    <div className="hidden mobile:contents">
                      <BottomSheetHeader
                        title={currentIntegrationText}
                        onClose={() => setShowSettings(false)}
                      />
                    </div>
                    <div
                      {...clickable(() => setShowSettings(!showSettings))}
                      aria-expanded={showSettings}
                      className={clsx(
                        'bg-btnSimple border border-btnBorder rounded-[10px] flex items-center gap-[8px] cursor-pointer h-[44px] px-[12px] transition-colors hover:bg-btnHover mobile:hidden',
                        showSettings ? '!rounded-b-none' : ''
                      )}
                    >
                      <div className="flex-1 text-[14px] font-[600] text-newTextColor">
                        {currentIntegrationText}
                      </div>
                      <div>
                        <ChevronDownIcon
                          rotated={showSettings}
                          className="text-textItemBlur"
                        />
                      </div>
                    </div>
                    <div
                      className={clsx(
                        !showSettings ? 'hidden' : 'flex-1',
                        'text-[14px] text-textColor font-[500] relative mobile:min-h-0 mobile:overflow-y-auto mobile:overscroll-contain'
                      )}
                    >
                      <div className="absolute mobile:static left-0 top-0 w-full h-full mobile:h-auto flex flex-col overflow-x-hidden overflow-y-auto scrollbar scrollbar-thumb-newBgColorInner scrollbar-track-newColColor">
                        <MediaSettingsSection />
                        <div
                          id="social-settings"
                          className="flex flex-col gap-[20px] bg-newBgColor mobile:bg-transparent"
                        />
                      </div>
                    </div>
                    <div className="hidden mobile:contents">
                      <BottomSheetButton
                        label={t('done', 'Done')}
                        onClick={() => setShowSettings(false)}
                      />
                    </div>
                    <style>
                      {`#social-settings [data-id="${current}"] {display: block !important;}`}
                    </style>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div
            className={clsx(
              'w-[580px] tablet:w-[440px] mobile:!w-full flex flex-col mobile:flex-1',
              mobileTab === 'edit' && 'mobile:hidden'
            )}
          >
            <div className="bg-newBgColor h-[65px] rounded-e-[16px] !rounded-b-[0] mobile:hidden flex items-center px-[20px] font-heading text-[18px] font-[600]">
              <div className="flex-1">{t('post_preview', 'Post Preview')}</div>
              <div
                {...clickable(askClose, t('close', 'Close'))}
                className="cursor-pointer mobile:hidden w-[32px] h-[32px] -me-[6px] rounded-[8px] flex items-center justify-center text-textItemBlur hover:text-newTextColor hover:bg-boxHover transition-colors">
                <CloseIcon />
              </div>
            </div>
            <div className="flex-1 relative">
              <Scrollable
                scrollClasses="!pe-[20px]"
                className="absolute mobile:static top-0 p-[20px] pe-[8px] mobile:p-[16px] left-0 w-full h-full mobile:h-auto overflow-x-hidden overflow-y-scroll mobile:overflow-y-visible scrollbar scrollbar-thumb-newColColor scrollbar-track-newBgColorInner"
              >
                <ShowAllProviders ref={ref} />
              </Scrollable>
            </div>
          </div>
        </div>
        <div className="select-none h-[84px] py-[20px] border-t border-newBorder flex items-center mobile:hidden">
          <div className="flex-1 flex ps-[20px] gap-[8px]">
            {/* keep a single tags component mounted, the tags sheet has its own */}
            {!dummy && mobileSheet !== 'tags' && (
              <TagsComponent
                name="tags"
                label={t('tags', 'Tags')}
                initial={tags}
                onChange={(e) => {
                  setTags(e.target.value);
                }}
              />
            )}

            {!dummy && !addEditSets && (
              <RepeatComponent repeat={repeater} onChange={setRepeater} />
            )}
          </div>
          {/* pe-[40px]: clear of the assistant button in the corner of the screen */}
          <div className="pe-[40px] flex items-center justify-end gap-[8px]">
            {existingData?.integration && (
              <button
                onClick={deletePost}
                className="cursor-pointer flex text-red-500 gap-[8px] items-center h-[40px] px-[12px] rounded-[10px] hover:bg-red-500/10 transition-colors text-[14px] font-[600]"
              >
                <div>
                  <TrashIcon />
                </div>
                <div>{t('delete_post', 'Delete Post')}</div>
              </button>
            )}
            {!addEditSets && (
              <DatePicker onChange={setPickerDate} date={pickerDate} />
            )}
            {!addEditSets && (
              <button
                disabled={
                  selectedIntegrations.length === 0 || loading || locked
                }
                onClick={schedule('draft')}
                className="relative cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 px-[16px] h-[40px] border border-btnBorder bg-btnSimple hover:bg-btnHover transition-colors justify-center items-center flex rounded-[10px] text-[14px] font-[600]"
              >
                {loading && (
                  <div className="absolute left-[50%] top-[50%] -translate-y-[50%] -translate-x-[50%]">
                    <div className="animate-spin h-[20px] w-[20px] border-4 border-textColor border-t-transparent rounded-full" />
                  </div>
                )}
                <div className={clsx(loading && 'invisible')}>
                  {t('save_as_draft', 'Save as Draft')}
                </div>
              </button>
            )}
            {addEditSets && (
              <button
                className="text-white text-[14px] font-[600] min-w-[180px] btnSub disabled:cursor-not-allowed disabled:opacity-80 outline-none gap-[8px] flex justify-center items-center h-[40px] rounded-[10px] bg-btnPrimary hover:brightness-[1.15] ps-[20px] pe-[16px]"
                disabled={
                  selectedIntegrations.length === 0 || loading || locked
                }
                onClick={schedule('draft')}
              >
                {t('save_set', 'Save template')}
              </button>
            )}
            {!addEditSets && (
              <div ref={postNowRef} className="group cursor-pointer relative">
                <button
                  disabled={
                    selectedIntegrations.length === 0 || loading || locked
                  }
                  onClick={schedule('schedule')}
                  className="text-white relative min-w-[180px] btnSub disabled:cursor-not-allowed disabled:opacity-80 enabled:hover:brightness-[1.15] outline-none gap-[8px] flex justify-center items-center h-[40px] rounded-[10px] bg-btnPrimary ps-[20px] pe-[16px]"
                >
                  {loading && (
                    <div className="absolute left-[50%] top-[50%] -translate-y-[50%] -translate-x-[50%]">
                      <div className="animate-spin h-[20px] w-[20px] border-4 border-white border-t-transparent rounded-full" />
                    </div>
                  )}
                  <div
                    className={clsx(
                      'text-[14px] font-[600]',
                      loading && 'invisible'
                    )}
                  >
                    {selectedIntegrations.length === 0
                      ? t('choose_a_channel', 'Choose a channel')
                      : scheduleLabel}
                  </div>
                  {!dummy && (
                    <div
                      {...clickable((e) => {
                        e.stopPropagation();
                        setShowPostNow(!showPostNow);
                      }, t('more_options', 'More options'))}
                      aria-expanded={showPostNow}
                      className="flex justify-center items-center h-[20px] w-[20px] pt-[4px] arrow-change"
                    >
                      <DropdownArrowSmallIcon
                        className={clsx(
                          'group-hover:rotate-180 text-white',
                          showPostNow && 'rotate-180'
                        )}
                      />
                    </div>
                  )}
                </button>

                {!dummy && (
                  <button
                    onClick={schedule('now')}
                    disabled={
                      selectedIntegrations.length === 0 || loading || locked
                    }
                    className={clsx(
                      'rounded-[12px] border border-newBorder shadow-menu z-[300] disabled:cursor-not-allowed disabled:opacity-80 absolute bottom-[100%] -left-[12px] p-[12px] w-[206px] bg-newBgColorInner',
                      showPostNow ? 'flex' : 'hidden group-hover:flex'
                    )}
                  >
                    <div className="text-white text-[14px] font-[600] rounded-[10px] bg-btnPrimary hover:brightness-[1.15] h-[40px] w-full flex justify-center items-center post-now">
                      {t('post_now', 'Post Now')}
                    </div>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      {mobileSheet === 'channels' && (
        <BottomSheet
          title={t('select_channels', 'Select Channels')}
          onClose={() => setMobileSheet(null)}
          button={{
            label: t('done', 'Done'),
            onClick: () => setMobileSheet(null),
            disabled: selectedIntegrations.length === 0,
          }}
        >
          {!dummy && (
            <div className="flex pb-[8px] empty:hidden">
              <SelectCustomer
                onChange={changeCustomer}
                integrations={integrations}
                customer={customer}
                allowAll={true}
                list={true}
              />
            </div>
          )}
          <PicksSocialsComponent list={true} customer={customer} />
        </BottomSheet>
      )}
      {mobileSheet === 'settings' && (
        <BottomSheet
          title={t('settings', 'Settings')}
          onClose={() => setMobileSheet(null)}
        >
          <div className="flex flex-col gap-[12px] pb-[30px]">
            {(hasChannelSettings || hasMediaSettings) && (
              <BottomSheetRow
                icon={<SettingsOutlineIcon size={24} />}
                label={
                  current === 'global'
                    ? t('channels_settings', 'Channel Settings')
                    : `${integrations.find((p) => p.id === current)?.name} ${t(
                        'channel_settings',
                        'Settings'
                      )}`
                }
                onClick={() => {
                  setMobileSheet(null);
                  setShowSettings(true);
                }}
              />
            )}
            <BottomSheetRow
              icon={<TagIcon width={24} height={24} />}
              label={t('add_tag', 'Add Tag')}
              onClick={() => setMobileSheet('tags')}
            />
            {!addEditSets && (
              <BottomSheetRow
                icon={<RepeatIcon size={24} />}
                label={t('repeat_post', 'Repeat Post')}
                onClick={() => setMobileSheet('repeat')}
              />
            )}
            {existingData?.integration && (
              <div
                onClick={deletePost}
                className="flex items-center gap-[12px] py-[8px] cursor-pointer text-[#FF3F3F]"
              >
                <TrashIcon size={24} />
                <div className="text-[15px] font-[600]">
                  {t('delete_post', 'Delete Post')}
                </div>
              </div>
            )}
          </div>
        </BottomSheet>
      )}
      {mobileSheet === 'tags' && (
        <BottomSheet
          title={t('add_tag', 'Add Tag')}
          onClose={() => setMobileSheet(null)}
          button={{
            label: t('done', 'Done'),
            onClick: () => setMobileSheet(null),
          }}
        >
          <TagsComponent
            name="tags"
            label={t('tags', 'Tags')}
            initial={tags}
            onChange={(e) => {
              setTags(e.target.value);
            }}
            list={true}
          />
        </BottomSheet>
      )}
      {mobileSheet === 'date' && (
        <BottomSheet
          title={t('change_date_or_time', 'Change Date or Time')}
          onClose={() => setMobileSheet(null)}
          button={{
            label: t('save', 'Save'),
            onClick: () => {
              setPickerDate(dateDraft);
              setMobileSheet(null);
            },
          }}
        >
          <DatePickerPanel
            date={dateDraft}
            onChange={setDateDraft}
            sheet={true}
          />
        </BottomSheet>
      )}
      {mobileSheet === 'repeat' && (
        <BottomSheet
          title={t('repeat_post', 'Repeat Post')}
          onClose={() => setMobileSheet(null)}
          button={{
            label: t('done', 'Done'),
            onClick: () => setMobileSheet(null),
          }}
        >
          <RepeatComponent
            repeat={repeater}
            onChange={setRepeater}
            list={true}
          />
        </BottomSheet>
      )}
      <CopilotPopup
        className="mobile:!z-[460] mobile:!bottom-[112px]"
        hitEscapeToClose={false}
        clickOutsideToClose={true}
        instructions={`
You are an assistant that help the user to schedule their social media posts,
Here are the things you can do:
- Add a new comment / post to the list of posts
- Delete a comment / post from the list of posts
- Add content to the comment / post
- Activate or deactivate the comment / post

Post content can be added using the addPostContentFor{num} function.
After using the addPostFor{num} it will create a new addPostContentFor{num+ 1} function.
`}
        labels={{
          title: t('your_assistant', 'Your Assistant'),
          initial: t(
            'assistant_initial_message',
            'Hi! I can help you to refine your social media posts.'
          ),
        }}
      />
    </div>
  );
};

const Scrollable: FC<{
  className: string;
  scrollClasses: string;
  children: ReactNode;
}> = ({ className, scrollClasses, children }) => {
  const ref = useRef(undefined);
  const hasScroll = useHasScroll(ref);
  return (
    <div className={clsx(className, hasScroll && scrollClasses)} ref={ref}>
      {children}
    </div>
  );
};

const ChannelsChecklist: FC<{
  description: ReactNode;
  channels: {
    id: string;
    name?: string;
    picture?: string;
    identifier?: string;
    status: string;
    effect?: { ticked: string; unticked: string };
    checked: boolean;
    locked?: boolean;
  }[];
  needsChannel?: boolean;
  confirmLabel: (ids: string[]) => string;
  onConfirm: (ids: string[]) => void;
}> = ({ description, channels, needsChannel, confirmLabel, onConfirm }) => {
  const t = useT();
  const [ids, setIds] = useState(
    channels.filter((p) => p.checked).map((p) => p.id)
  );
  const selectable = channels.filter((p) => !p.locked);
  const allSelected = selectable.every((p) => ids.includes(p.id));
  return (
    <div className="flex flex-col">
      <div className="text-[20px] mb-[10px]">{description}</div>
      {selectable.length > 5 && (
        <div
          onClick={() =>
            setIds((ticked) => [
              ...ticked.filter((id) => !selectable.some((p) => p.id === id)),
              ...(allSelected ? [] : selectable.map((p) => p.id)),
            ])
          }
          className="py-[10px] text-[14px] font-[600] flex items-center gap-[10px] cursor-pointer select-none"
        >
          <Check onChange={() => {}} value={allSelected} />
          <div>{t('select_all', 'Select all')}</div>
        </div>
      )}
      <div className="flex flex-col mb-[20px] max-h-[320px] overflow-y-auto scrollbar scrollbar-thumb-fifth scrollbar-track-newBgColor">
        {channels.map((p) => (
          <div
            key={p.id}
            onClick={() =>
              setIds((ticked) =>
                ticked.includes(p.id)
                  ? ticked.filter((id) => id !== p.id)
                  : [...ticked, p.id]
              )
            }
            className={clsx(
              'py-[10px] text-[14px] font-[500] flex items-center gap-[10px] cursor-pointer select-none',
              p.locked && 'opacity-50 pointer-events-none'
            )}
          >
            <div className={clsx(p.locked && 'invisible')}>
              <Check onChange={() => {}} value={ids.includes(p.id)} />
            </div>
            <div className="relative shrink-0">
              <img
                className="w-[24px] h-[24px] rounded-full"
                src={p.picture || '/no-picture.jpg'}
                alt=""
              />
              {!!p.identifier && (
                <SafeImage
                  src={`/icons/platforms/${p.identifier}.png`}
                  className="rounded-full absolute z-10 -bottom-[5px] -end-[5px] border border-fifth"
                  alt={p.identifier}
                  width={15}
                  height={15}
                />
              )}
            </div>
            <div className="flex-1 min-w-0 flex flex-wrap items-center gap-x-[10px]">
              <div className="truncate max-w-full">{p.name}</div>
              <div className="text-[12px] opacity-60">
                {[
                  p.status,
                  p.effect?.[ids.includes(p.id) ? 'ticked' : 'unticked'],
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            </div>
          </div>
        ))}
      </div>
      <Button
        type="button"
        disabled={needsChannel && !ids.length}
        onClick={() => onConfirm(ids)}
      >
        {confirmLabel(ids)}
      </Button>
    </div>
  );
};
