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
import {
  ChooseClient,
  ClientDot,
  isUsable,
  NO_CLIENT,
  PicksSocialsComponent,
} from '@gitroom/frontend/components/new-launch/picks.socials.component';
import { Integrations } from '@gitroom/frontend/components/launches/calendar.context';
import { fromUtc } from '@gitroom/frontend/components/layout/set.timezone';
import { useReconnectChannel } from '@gitroom/frontend/components/layout/use.reconnect.channel';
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
import { capitalize, sortBy, uniq, uniqBy } from 'lodash';
import { CopilotPopup } from '@copilotkit/react-ui';
import { DummyCodeComponent } from '@gitroom/frontend/components/new-launch/dummy.code.component';
import { CreationMethodBadge } from '@gitroom/frontend/components/launches/creation.method.badge';
import {
  SettingsOutlineIcon,
  ChevronDownIcon,
  CloseIcon,
  TrashIcon,
  DropdownArrowIcon,
  DropdownArrowSmallIcon,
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
import { isUSCitizen } from '@gitroom/frontend/components/launches/helpers/isuscitizen.utils';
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

// a date and time as people say them, like "Fri 25 Dec, 10:00"
const whenFormat = () =>
  isUSCitizen() ? 'ddd D MMM, h:mm A' : 'ddd D MMM, HH:mm';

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

  // the date sheet applies its changes only on save
  const [dateDraft, setDateDraft] = useState(date);
  const [moveAllDraft, setMoveAllDraft] = useState(true);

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
  // the channels a new time can still apply to
  const movable = existingPosts.filter(
    (p) =>
      !!p.integration &&
      p.posts?.[0]?.state !== 'PUBLISHED' &&
      (p.posts?.[0]?.state !== 'QUEUE' || waiting(p))
  );
  const canMoveAll = movable.length > 1 && movable.includes(channel);
  // they move together, unless they were given different times before
  const [moveAll, setMoveAll] = useState(
    () => uniqBy(movable, (p) => String(p.posts[0].publishDate)).length <= 1
  );
  const setDateOf = (p: (typeof existingPosts)[number], day: dayjs.Dayjs) =>
    channelDates[p.integration]
      ? setChannelDate(p.integration, day)
      : setDate(day);
  const setPickerDate = (newDate: dayjs.Dayjs, all = moveAll) => {
    if (!canMoveAll) {
      if (channelDate) {
        setChannelDate(current, newDate);
        return;
      }
      setDate(newDate);
      return;
    }
    setMoveAll(all);
    for (const p of movable) {
      if (all || p === channel) {
        setDateOf(p, newDate);
      } else if (moveAll) {
        // it moved along before: back to the time it had
        setDateOf(p, fromUtc(p.posts[0].publishDate));
      }
    }
  };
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
  // of other clients are unselected. Going across clients is chosen on purpose
  const clients = useMemo(
    () =>
      uniq(
        integrations
          .filter(isUsable)
          .map((p) => p.customer?.id)
          .filter((id): id is string => !!id)
      ),
    [integrations]
  );
  // a template has its channels from every client, like the posts made from it
  const asksClient =
    !existingData.integration && !dummy && !addEditSets && clients.length > 1;
  const [{ customer, several }, setClient] = useState(() => {
    // the channels it opens with are only selected after this first render
    const preselected = [
      ...(props.selectedChannels || []),
      ...(props.set?.posts || []).map((p: any) => p.integration?.id),
    ];
    const chosen = uniq(
      integrations
        .filter((p) => preselected.includes(p.id))
        .map((p) => p.customer?.id || NO_CLIENT)
    );
    if (chosen.length) {
      return {
        customer: chosen.length === 1 ? chosen[0] : '',
        several: chosen.length > 1,
      };
    }
    return {
      customer: clients.find((id) => id === props.customer) || '',
      several: false,
    };
  });
  const clientMissing = asksClient && !customer && !several;
  const changeCustomer = useCallback(
    (value: string) => {
      setClient({ customer: value, several: false });
      const { selectedIntegrations, setCurrent } = useLaunchStore.getState();
      const kept = selectedIntegrations.filter(
        (p) => (p.integration?.customer?.id || NO_CLIENT) === value
      );
      if (kept.length === selectedIntegrations.length) {
        return;
      }
      setCurrent('global');
      setSelectedIntegrations(
        kept.map((p) => ({
          settings: p.settings,
          selectedIntegrations: p.integration,
        }))
      );
    },
    [setSelectedIntegrations]
  );
  const customerName =
    customer === NO_CLIENT
      ? t('no_client', 'No client')
      : integrations.find((p) => p.customer?.id === customer)?.customer?.name;

  const channelsCount = (count: number) =>
    count === 1
      ? t('channel_one', '1 channel')
      : t('channels_count', '{{count}} channels', { count });
  // whose channels the post goes to, next to the button that sends it
  const chosenClients = uniqBy(
    selectedIntegrations
      .map((p) => p.integration.customer)
      .filter((p) => !!p?.id),
    (p) => p!.id
  ).map((p) => p!.name || '');
  const withoutClient = selectedIntegrations.filter(
    (p) => !p.integration.customer?.id
  ).length;
  const forWhom =
    !selectedIntegrations.length || (!clients.length && !chosenClients.length)
      ? ''
      : chosenClients.length > 1
      ? t('for_several_clients', 'For {{count}} clients: {{clients}}', {
          count: chosenClients.length,
          clients: [
            ...chosenClients,
            ...(withoutClient ? [t('no_client', 'No client')] : []),
          ].join(', '),
          interpolation: { escapeValue: false },
        })
      : chosenClients.length && withoutClient
      ? t(
          'for_client_and_no_client',
          'For {{client}} and channels without a client',
          { client: chosenClients[0], interpolation: { escapeValue: false } }
        )
      : chosenClients.length
      ? t('for_client_channels', 'For {{client}} · {{channels}}', {
          client: chosenClients[0],
          channels: channelsCount(selectedIntegrations.length),
          interpolation: { escapeValue: false },
        })
      : channelsCount(selectedIntegrations.length);

  const unsaved = useCallback(
    () =>
      !!props.unsaved ||
      settingsTouched.current ||
      (!!untouched.current && untouched.current !== editorValues()),
    [props.unsaved]
  );
  // Escape
  useAskBeforeClose(unsaved);

  // a post that never went out can be kept as a draft
  const canBeDraft =
    !addEditSets &&
    !locked &&
    (!existingData.integration || channel.posts?.[0]?.state === 'DRAFT');
  const askClose = async () => {
    if (!activateExitButton || dummy) {
      return;
    }

    if (unsaved()) {
      const answer = await new Promise<'stay' | 'leave' | 'draft'>(
        (resolve) => {
          const choose = (value: 'stay' | 'leave' | 'draft') => () => {
            modal.closeById('close-editor');
            resolve(value);
          };
          modal.openModal({
            id: 'close-editor',
            title: t('close_editor_title', 'Close the post?'),
            onClose: () => resolve('stay'),
            children: (
              <div className="flex flex-col">
                <div className="max-w-[520px] text-[14px] leading-[21px] text-textItemBlur">
                  {t(
                    'close_editor_question',
                    'Changes you did not save will be lost.'
                  )}
                  {canBeDraft && !selectedIntegrations.length && (
                    <>
                      {' '}
                      {t(
                        'choose_channel_to_keep_draft',
                        'Choose a channel to keep it as a draft.'
                      )}
                    </>
                  )}
                </div>
                <div className="flex justify-end gap-[8px] mt-[24px] mobile:flex-col-reverse">
                  <Button
                    secondary={true}
                    className="!text-red-600 dark:!text-red-400"
                    onClick={choose('leave')}
                  >
                    {t('close_without_saving', 'Close without saving')}
                  </Button>
                  <Button
                    secondary={canBeDraft && !!selectedIntegrations.length}
                    onClick={choose('stay')}
                  >
                    {t('keep_editing', 'Keep editing')}
                  </Button>
                  {canBeDraft && !!selectedIntegrations.length && (
                    <Button onClick={choose('draft')}>
                      {t('save_as_draft', 'Save as draft')}
                    </Button>
                  )}
                </div>
              </div>
            ),
          });
        }
      );
      if (answer === 'draft') {
        await schedule('draft')();
        return;
      }
      if (answer === 'stay') {
        return;
      }
    }

    if (customClose) {
      customClose();
      return;
    }
    modal.closeAll();
  };

  // Escape asks the same as the close button, after it closed what is open in
  // the editor. On the dialog, so what is opened over it gets its own keys
  const root = useRef<HTMLDivElement>(null);
  const onEscape = useRef<(e: KeyboardEvent) => void>(() => {});
  onEscape.current = (e) => {
    const target = e.target as HTMLInputElement;
    if (
      e.key !== 'Escape' ||
      e.isComposing ||
      e.defaultPrevented ||
      // a filled field is left first, see the modal
      (/^(INPUT|TEXTAREA)$/.test(target?.tagName) && !!target.value)
    ) {
      return;
    }
    if (mobileSheet || showPostNow) {
      e.stopPropagation();
      setMobileSheet(null);
      setShowPostNow(false);
      return;
    }
    if (activateExitButton && !dummy && unsaved()) {
      e.stopPropagation();
      askClose();
    }
  };
  useEffect(() => {
    const dialog = root.current?.closest<HTMLElement>('[role="dialog"]');
    if (!dialog) {
      return;
    }
    const listener = (e: KeyboardEvent) => onEscape.current(e);
    dialog.addEventListener('keydown', listener);
    return () => dialog.removeEventListener('keydown', listener);
  }, []);

  // signing in again leaves the page
  const reconnect = useReconnectChannel();
  const reconnectChannel = async (integration: Integrations) => {
    if (
      unsaved() &&
      !(await deleteDialog(
        t(
          'reconnect_leaves_editor',
          'You leave this page to sign in again. Changes you did not save will be lost.'
        ),
        t('reconnect', 'Reconnect'),
        t('reconnect_channel_title', 'Reconnect {{name}} now?', {
          name: integration.name,
          interpolation: { escapeValue: false },
        }),
        t('keep_editing', 'Keep editing')
      ))
    ) {
      return;
    }
    reconnect(integration);
  };
  // chosen channels that lost their login, a post can't go out on them
  const disconnected = selectedIntegrations
    .map((p) => integrations.find((i) => i.id === p.integration.id)!)
    .filter((p) => p?.refreshNeeded);
  const failedPosts = existingPosts.filter(
    (p) => p.posts?.[0]?.state === 'ERROR'
  );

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
          title: t('delete_post', 'Delete post'),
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
                  ? t('delete_post', 'Delete post')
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
          'delete_one_post_question',
          'The post on {{channel}} from {{date}} will be deleted.',
          {
            channel: integrations.find((p) => p.id === existingData.integration)
              ?.name,
            date: fromUtc(existingData.posts?.[0]?.publishDate).format(
              whenFormat()
            ),
            interpolation: { escapeValue: false },
          }
        ) +
          (existingData.posts?.[0]?.state === 'PUBLISHED'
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
                  ? t('save_as_draft', 'Save as draft')
                  : type === 'now'
                  ? t('post_now', 'Post now')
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
                      return t('save_as_draft', 'Save as draft');
                    }
                    // channels whose date already passed are posted now
                    const now = type === 'now' || moving.every(passed);
                    if (type === 'now' || scheduling) {
                      return now
                        ? t('post_now', 'Post now')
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
                        ? t('post_now', 'Post now')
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

      // the channels the post goes to, with their clients
      const goesTo = t(
        'goes_out_right_away_on',
        'It goes out right away on {{channels}}.',
        {
          channels: selectedIntegrations
            .map(({ integration }) =>
              integration.customer?.name
                ? `${integration.name} (${integration.customer.name})`
                : integration.name
            )
            .join(', '),
          interpolation: { escapeValue: false },
        }
      );

      // a draft, a failed or a new post whose date already passed goes out
      // right away
      if (
        type === 'schedule' &&
        !dummy &&
        !existingData.siblings?.length &&
        !republishing.length &&
        dayjs().isAfter(date.utc()) &&
        !(existingData?.posts?.[0]?.state === 'ERROR'
          ? await deleteDialog(
              goesTo,
              t('try_again_now', 'Try again now'),
              t('try_again_now_title', 'Try again now?'),
              t('go_back', 'Go back')
            )
          : await deleteDialog(
              t(
                'post_date_passed_post_now_warning',
                'The date of this post already passed, so it will be posted now.'
              ),
              t('post_now', 'Post now'),
              t('date_passed_title', 'Post it now?'),
              t('change_the_date', 'Change the date')
            ))
      ) {
        return;
      }

      // it can't be taken back, so it asks once. A post with other channels, or
      // one that went out already, asked its own question above
      if (
        type === 'now' &&
        !dummy &&
        !existingData.siblings?.length &&
        !republishing.length &&
        !(await deleteDialog(
          goesTo,
          t('post_now', 'Post now'),
          selectedIntegrations.length === 1
            ? t('post_now_one_title', 'Post now to 1 channel?')
            : t('post_now_count_title', 'Post now to {{count}} channels?', {
                count: selectedIntegrations.length,
              }),
          t('go_back', 'Go back')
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
                'shorten_links_hint',
                'Short links show you how many people click them.'
              ),
              t('shorten_links', 'Shorten links'),
              t('shorten_links_title', 'Shorten the links?'),
              t('keep_links', 'Keep links')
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
          // which channels of the post have another time now
          const moved = existingPosts.filter(
            (p) =>
              p.posts?.[0]?.publishDate &&
              !(channelDates[p.integration] || date).isSame(
                fromUtc(p.posts[0].publishDate),
                'minute'
              )
          );
          const movedTo = uniq(
            moved.map((p) =>
              (channelDates[p.integration] || date).format(whenFormat())
            )
          );
          const movedMessage = !moved.length
            ? ''
            : moved.length === 1
            ? t('one_channel_moved', '{{channel}} moved to {{date}}', {
                channel: integrations.find((p) => p.id === moved[0].integration)
                  ?.name,
                date: movedTo[0],
                interpolation: { escapeValue: false },
              })
            : movedTo.length === 1
            ? t(
                'count_channels_moved',
                '{{count}} channels moved to {{date}}',
                { count: moved.length, date: movedTo[0] }
              )
            : t(
                'count_channels_moved_times',
                '{{count}} channels have a new time',
                { count: moved.length }
              );
          mutate();
          props.onSaved?.(savedPost, type);
          toaster.show(
            type === 'draft'
              ? t('draft_saved', 'Draft saved')
              : type === 'now'
              ? t(
                  'posting_now',
                  'Posting now. The calendar shows when it is out.'
                )
              : !existingData.integration
              ? t('scheduled_for_date', 'Scheduled for {{date}}', {
                  date: date.format(whenFormat()),
                })
              : movedMessage || t('changes_saved', 'Changes saved')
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

  // the button says what happens: when the post goes out, or that it's changed
  const isNewSchedule =
    !existingData?.integration || existingData?.posts?.[0]?.state === 'DRAFT';
  const failed = channel.posts?.[0]?.state === 'ERROR';
  const failedPassed = failed && !!passed(channel);
  // trying again on a channel without a login fails again, the changes can
  // still be saved
  const canRetry = !disconnected.some((p) => p.id === channel.integration);
  const mainAction = schedule(
    failedPassed && !canRetry ? 'update' : 'schedule'
  );
  const canPostNow = !dummy && !disconnected.length;
  const cannotSave = selectedIntegrations.length === 0 || loading || locked;
  const showArrow = canPostNow && !cannotSave;
  const scheduleLabel = dummy
    ? t('create_output', 'Create output')
    : failedPassed && canRetry
    ? t('try_again_now', 'Try again now')
    : isNewSchedule || (failed && !failedPassed)
    ? t('schedule_for_date', 'Schedule for {{date}}', {
        date: pickerDate.format(whenFormat()),
      })
    : t('save_changes', 'Save changes');
  const postNowLabel =
    selectedIntegrations.length === 1
      ? t('post_now_one', 'Post now to 1 channel')
      : t('post_now_count', 'Post now to {{count}} channels', {
          count: selectedIntegrations.length,
        });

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
          onClick: mainAction,
        },
        ...(canPostNow
          ? [
              {
                label: postNowLabel,
                variant: 'secondary' as const,
                onClick: schedule('now'),
              },
            ]
          : []),
        {
          label: t('save_as_draft', 'Save as draft'),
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
      className="hidden mobile:flex shrink-0 w-[32px] h-[44px] justify-end items-center cursor-pointer text-textItemBlur"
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
        mobileTab === 'preview' ? 'text-newTableTextFocused' : 'text-textItemBlur'
      )}
    >
      <EyeIcon />
    </div>
  );

  // the client, then its channels: at the top of the editor, or in the sheet
  // of phones
  const chooseChannels = (list?: boolean) =>
    clientMissing ? (
      <ChooseClient
        integrations={integrations}
        onChange={changeCustomer}
        onSeveral={() => setClient({ customer: '', several: true })}
      />
    ) : (
      <div className="flex flex-col gap-[12px]">
        {asksClient && (
          <div className="flex items-center gap-[10px] min-h-[24px] text-[14px] font-[600]">
            {!several && (
              <ClientDot id={customer === NO_CLIENT ? undefined : customer} />
            )}
            <span className="min-w-0 truncate">
              {several ? t('several_clients', 'Several clients') : customerName}
            </span>
            <button
              type="button"
              onClick={() => setClient({ customer: '', several: false })}
              className="shrink-0 min-h-[24px] mobile:min-h-[44px] text-[13px] font-[500] text-textItemBlur underline hover:text-newTextColor"
            >
              {several
                ? t('choose_one_client', 'Choose one client')
                : t('change_client', 'Change client')}
            </button>
          </div>
        )}
        <PicksSocialsComponent
          toolTip={!list}
          list={list}
          customer={asksClient ? customer : ''}
          grouped={
            asksClient
              ? several
              : !existingData.integration && clients.length > 1
          }
          onReconnect={reconnectChannel}
        />
      </div>
    );

  // which channels of the post the picked time is for
  const dateFor = (value: boolean, onChange: (all: boolean) => void) =>
    canMoveAll && (
      <div
        role="radiogroup"
        aria-label={t('change_the_time_of', 'Change the time of')}
        className="flex flex-col gap-[6px] mb-[12px] pb-[12px] border-b border-newBorder text-[13px]"
      >
        <div className="font-[600]">
          {t('change_the_time_of', 'Change the time of')}
        </div>
        {[true, false].map((all) => (
          <label
            key={String(all)}
            className="flex items-center gap-[8px] min-h-[24px] mobile:min-h-[44px] cursor-pointer"
          >
            <input
              type="radio"
              name="move-channels"
              className="accent-btnPrimary"
              checked={value === all}
              onChange={() => onChange(all)}
            />
            <span className="max-w-[240px] truncate">
              {all
                ? t('all_count_channels', 'All {{count}} channels', {
                    count: movable.length,
                  })
                : t('only_channel', 'Only {{channel}}', {
                    channel: integrations.find(
                      (p) => p.id === channel.integration
                    )?.name,
                    interpolation: { escapeValue: false },
                  })}
            </span>
          </label>
        ))}
      </div>
    );

  // what keeps the post from going out, until it is solved
  const problems = (!!failedPosts.length || !!disconnected.length) && (
    <div className="flex flex-col gap-[8px]">
      {failedPosts.map((p) => {
        const integration = integrations.find((i) => i.id === p.integration);
        const post = p.posts[0];
        const values = {
          channel: integration?.name,
          client: integration?.customer?.name,
          date: fromUtc(post.publishDate).format(whenFormat()),
          interpolation: { escapeValue: false },
        };
        return (
          <div
            key={p.integration}
            role="status"
            className="px-[14px] py-[10px] rounded-[10px] border border-red-500/40 bg-red-500/10 text-[13px] leading-[18px] text-newTextColor break-words"
          >
            <span className="font-[600] text-red-600 dark:text-red-400">
              {integration?.customer?.name
                ? t(
                    'not_published_on_client',
                    'Not published on {{channel}} ({{client}}), {{date}}.',
                    values
                  )
                : t(
                    'not_published_on',
                    'Not published on {{channel}}, {{date}}.',
                    values
                  )}
            </span>{' '}
            {post.error ||
              (!integration?.refreshNeeded &&
                t(
                  'network_gave_no_reason',
                  'The network did not say why. Check the post, then try again.'
                ))}
          </div>
        );
      })}
      {disconnected.map((p) => (
        <div
          key={p.id}
          role="status"
          className="px-[14px] py-[8px] rounded-[10px] border border-amber-500/40 bg-amber-500/10 text-[13px] leading-[18px] text-newTextColor flex flex-wrap items-center gap-[10px]"
        >
          <span className="flex-1 min-w-[200px]">
            {t(
              'channel_is_disconnected',
              "{{name}} is disconnected. This post can't go out until you reconnect it.",
              { name: p.name, interpolation: { escapeValue: false } }
            )}
          </span>
          <button
            type="button"
            onClick={() => reconnectChannel(p)}
            className="shrink-0 h-[32px] mobile:h-[44px] px-[12px] rounded-[8px] border border-btnBorder bg-btnSimple text-btnText text-[13px] font-[600] hover:bg-btnHover transition-colors"
          >
            {t('reconnect', 'Reconnect')}
          </button>
        </div>
      ))}
    </div>
  );

  return (
    <div
      ref={root}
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
          menuLabel={
            !existingData.integration || isNewSchedule
              ? t('schedule', 'Schedule')
              : t('save', 'Save')
          }
        >
          {/* a template has no date or repeat, each post made from it does */}
          {!addEditSets && (
            <DatePicker
              onChange={setPickerDate}
              date={pickerDate}
              onOpen={() => {
                setDateDraft(pickerDate);
                setMoveAllDraft(moveAll);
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
                ? t('edit_post_title', 'Edit post')
                : t('create_post_title', 'Create post')}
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
                  {problems}
                  <div
                    className={clsx(
                      'flex w-full',
                      !existingData.integration && 'mobile:hidden'
                    )}
                  >
                    {/* an existing post keeps its channels */}
                    <div className="flex flex-1 min-w-0 flex-col gap-[8px]">
                      {!existingData.integration && (
                        <div className="mobile:hidden text-[13px] font-[600] text-textItemBlur">
                          {clientMissing
                            ? t(
                                'which_client_question',
                                'Which client is this for?'
                              )
                            : t('where_to_post', 'Where should it be posted?')}
                        </div>
                      )}
                      {chooseChannels()}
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
                    {!existingData.integration && (
                      <div className="hidden mobile:flex items-center gap-[4px]">
                        <button
                          type="button"
                          onClick={() => setMobileSheet('channels')}
                          disabled={locked}
                          className="flex-1 min-w-0 h-[44px] px-[14px] rounded-[10px] border border-btnBorder bg-btnSimple text-btnText flex items-center gap-[8px] text-[14px] font-[600]"
                        >
                          <span className="flex-1 min-w-0 truncate text-start">
                            {selectedIntegrations.length
                              ? [
                                  chosenClients.length > 1
                                    ? t('count_clients', '{{count}} clients', {
                                        count: chosenClients.length,
                                      })
                                    : chosenClients[0],
                                  channelsCount(selectedIntegrations.length),
                                ]
                                  .filter(Boolean)
                                  .join(' · ')
                              : asksClient
                              ? t(
                                  'choose_client_and_channels',
                                  'Choose client and channels'
                                )
                              : t('choose_channels', 'Choose channels')}
                          </span>
                          <DropdownArrowIcon size={16} />
                        </button>
                        {previewButton}
                        {settingsButton}
                      </div>
                    )}
                    <div className="flex gap-[8px] mobile:items-center mobile:gap-[4px]">
                      <div
                        className={clsx(
                          'flex-1 min-w-0',
                          !selectedIntegrations.length && 'mobile:hidden'
                        )}
                      >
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
              <div className="flex-1">{t('post_preview', 'Post preview')}</div>
              <div
                {...clickable(askClose, t('close', 'Close'))}
                className="cursor-pointer mobile:hidden w-[32px] h-[32px] -me-[6px] rounded-[8px] flex items-center justify-center text-textItemBlur hover:text-newTextColor hover:bg-boxHover transition-colors"
              >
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
        <div className="select-none min-h-[84px] py-[20px] border-t border-newBorder flex flex-wrap items-center gap-y-[12px] mobile:hidden">
          <div className="flex-auto shrink-0 flex ps-[20px] gap-[8px]">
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
          <div className="ps-[20px] pe-[40px] ms-auto min-w-0 flex items-center justify-end gap-[8px]">
            {existingData?.integration && (
              <button
                onClick={deletePost}
                className="shrink-0 whitespace-nowrap cursor-pointer flex text-red-600 dark:text-red-400 gap-[8px] items-center h-[40px] px-[12px] rounded-[10px] hover:bg-red-500/10 transition-colors text-[14px] font-[600]"
              >
                <div>
                  <TrashIcon />
                </div>
                <div>{t('delete_post', 'Delete post')}</div>
              </button>
            )}
            {!!forWhom && (
              <div
                title={forWhom}
                className="min-w-0 max-w-[280px] line-clamp-2 text-end text-[13px] leading-[18px] font-[600] text-newTextColor"
              >
                {forWhom}
              </div>
            )}
            {!addEditSets && (
              <DatePicker onChange={setPickerDate} date={pickerDate}>
                {dateFor(moveAll, (all) => setPickerDate(pickerDate, all))}
              </DatePicker>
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
                  {t('save_as_draft', 'Save as draft')}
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
              <div ref={postNowRef} className="relative shrink-0 flex">
                <button
                  disabled={
                    selectedIntegrations.length === 0 || loading || locked
                  }
                  onClick={mainAction}
                  className={clsx(
                    'text-white relative min-w-[150px] btnSub disabled:cursor-not-allowed disabled:opacity-80 enabled:hover:brightness-[1.15] flex justify-center items-center h-[40px] bg-btnPrimary px-[18px]',
                    showArrow ? 'rounded-s-[10px]' : 'rounded-[10px]'
                  )}
                >
                  {loading && (
                    <div className="absolute left-[50%] top-[50%] -translate-y-[50%] -translate-x-[50%]">
                      <div className="animate-spin h-[20px] w-[20px] border-4 border-white border-t-transparent rounded-full" />
                    </div>
                  )}
                  <div
                    className={clsx(
                      'text-[14px] font-[600] whitespace-nowrap',
                      loading && 'invisible'
                    )}
                  >
                    {clientMissing && selectedIntegrations.length === 0
                      ? t('choose_a_client', 'Choose a client')
                      : selectedIntegrations.length === 0
                      ? t('choose_a_channel', 'Choose a channel')
                      : scheduleLabel}
                  </div>
                </button>
                {showArrow && (
                  <button
                    type="button"
                    onClick={() => setShowPostNow(!showPostNow)}
                    aria-label={t('more_options', 'More options')}
                    aria-expanded={showPostNow}
                    className="w-[36px] h-[40px] flex justify-center items-center rounded-e-[10px] border-s border-white/30 bg-btnPrimary text-white hover:brightness-[1.15]"
                  >
                    <DropdownArrowSmallIcon
                      className={clsx(
                        'text-white',
                        !showPostNow && 'rotate-180'
                      )}
                    />
                  </button>
                )}

                {showArrow && showPostNow && (
                  <div className="absolute z-[300] bottom-[100%] end-0 mb-[6px] p-[6px] min-w-[240px] rounded-[12px] border border-newBorder bg-newBgColorInner shadow-menu">
                    <button
                      type="button"
                      onClick={() => {
                        setShowPostNow(false);
                        schedule('now')();
                      }}
                      className="w-full h-[40px] px-[12px] rounded-[8px] text-start text-[14px] font-[500] text-newTextColor hover:bg-boxHover transition-colors"
                    >
                      {postNowLabel}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      {mobileSheet === 'channels' && (
        <BottomSheet
          title={
            clientMissing
              ? t('which_client_question', 'Which client is this for?')
              : t('select_channels', 'Select channels')
          }
          onClose={() => setMobileSheet(null)}
          button={{
            label: t('done', 'Done'),
            onClick: () => setMobileSheet(null),
            disabled: selectedIntegrations.length === 0,
          }}
        >
          {chooseChannels(true)}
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
                    ? t('channels_settings', 'Channel settings')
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
              label={t('add_tag', 'Add tag')}
              onClick={() => setMobileSheet('tags')}
            />
            {!addEditSets && (
              <BottomSheetRow
                icon={<RepeatIcon size={24} />}
                label={t('repeat_post', 'Repeat post')}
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
                  {t('delete_post', 'Delete post')}
                </div>
              </div>
            )}
          </div>
        </BottomSheet>
      )}
      {mobileSheet === 'tags' && (
        <BottomSheet
          title={t('add_tag', 'Add tag')}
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
          title={t('change_date_or_time', 'Change date or time')}
          onClose={() => setMobileSheet(null)}
          button={{
            label: t('save', 'Save'),
            onClick: () => {
              setPickerDate(dateDraft, moveAllDraft);
              setMobileSheet(null);
            },
          }}
        >
          {dateFor(moveAllDraft, setMoveAllDraft)}
          <DatePickerPanel
            date={dateDraft}
            onChange={setDateDraft}
            sheet={true}
          />
        </BottomSheet>
      )}
      {mobileSheet === 'repeat' && (
        <BottomSheet
          title={t('repeat_post', 'Repeat post')}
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
          title: t('your_assistant', 'Your assistant'),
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
