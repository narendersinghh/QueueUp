'use client';

import {
  AddProviderButton,
  CustomVariables,
  useAddProvider,
  useExtensionConnect,
} from '@gitroom/frontend/components/launches/add.provider.component';
import { FC, useCallback, useEffect, useMemo, useState } from 'react';
import { capitalize, groupBy, orderBy } from 'lodash';
import {
  CalendarWeekProvider,
  useCalendar,
} from '@gitroom/frontend/components/launches/calendar.context';
import {
  clientColor,
  clientInitials,
} from '@gitroom/frontend/components/launches/select.customer';
import { Filters } from '@gitroom/frontend/components/launches/filters';
import {
  ShareForReviewButton,
  ShareIcon,
  useShareForReview,
} from '@gitroom/frontend/components/review-links/review.links.modal';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { LoadingComponent } from '@gitroom/frontend/components/layout/loading';
import clsx from 'clsx';
import { useUser } from '../layout/user.context';
import { Menu } from '@gitroom/frontend/components/launches/menu/menu';
import { useRouter, useSearchParams } from 'next/navigation';
import { Integration } from '@prisma/client';
import ImageWithFallback from '@gitroom/react/helpers/image.with.fallback';
import {
  isBrandMark,
  PlatformIcon,
} from '@gitroom/frontend/components/ui/platform.icon.component';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useFireEvents } from '@gitroom/helpers/utils/use.fire.events';
import { Calendar } from './calendar';
import { useDrag, useDrop } from 'react-dnd';
import { DNDProvider } from '@gitroom/frontend/components/launches/helpers/dnd.provider';
import { GeneratorComponent } from './generator/generator';
import { useVariables } from '@gitroom/react/helpers/variable.context';
import { NewPost } from '@gitroom/frontend/components/launches/new.post';
import { CsvActions } from '@gitroom/frontend/components/launches/csv.actions';
import { preloadAddEditModal } from '@gitroom/frontend/components/new-launch/add.edit.modal.client';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useIntegrationList } from '@gitroom/frontend/components/launches/helpers/use.integration.list';
import useCookie from 'react-use-cookie';
import { Onboarding } from '@gitroom/frontend/components/onboarding/onboarding';
import { ChannelsAfterPayment } from '@gitroom/frontend/components/layout/check.payment';
import { HubspotInstalled } from '@gitroom/frontend/components/launches/hubspot.installed';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import { Input } from '@gitroom/react/form/input';
import { Button } from '@gitroom/react/form/button';
import { useCalendarCommandListener } from '@gitroom/frontend/components/launches/helpers/use.calendar.command';

// a see-through layer of a client's colour, over the surface below it
const clientWash = (color: string, percent: number) =>
  `linear-gradient(color-mix(in srgb, ${color} ${percent}%, transparent), color-mix(in srgb, ${color} ${percent}%, transparent))`;

export const SVGLine = () => {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="5" height="52" viewBox="0 0 5 52" fill="none" className="rtl:rotate-180">
      <path d="M0.5 4C0.5 1.79086 2.29086 0 4.5 0V52C2.29086 52 0.5 50.2091 0.5 48V4Z" className="fill-newTableTextFocused" />
    </svg>
  );
};
interface MenuComponentInterface {
  refreshChannel: (
    integration: Integration & {
      identifier: string;
    }
  ) => () => void;
  collapsed: boolean;
  continueIntegration: (integration: Integration) => () => void;
  totalNonDisabledChannels: number;
  mutate: (shouldReload?: boolean) => void;
  update: (shouldReload: boolean) => void;
}
export const OpenClose: FC<{
  isOpen: boolean;
}> = (props) => {
  const { isOpen } = props;
  return (
    <svg
      width="11"
      height="6"
      viewBox="0 0 22 12"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={clsx(
        'rotate-180 transition-all',
        isOpen ? 'rotate-180' : 'rotate-90'
      )}
    >
      <path
        d="M21.9245 11.3823C21.8489 11.5651 21.7207 11.7213 21.5563 11.8312C21.3919 11.9411 21.1986 11.9998 21.0008 11.9998H1.00079C0.802892 12 0.609399 11.9414 0.444805 11.8315C0.280212 11.7217 0.151917 11.5654 0.076165 11.3826C0.000412494 11.1998 -0.0193921 10.9986 0.0192583 10.8045C0.0579087 10.6104 0.153276 10.4322 0.293288 10.2923L10.2933 0.29231C10.3862 0.199333 10.4964 0.125575 10.6178 0.0752506C10.7392 0.0249263 10.8694 -0.000976562 11.0008 -0.000976562C11.1322 -0.000976562 11.2623 0.0249263 11.3837 0.0752506C11.5051 0.125575 11.6154 0.199333 11.7083 0.29231L21.7083 10.2923C21.8481 10.4322 21.9433 10.6105 21.9818 10.8045C22.0202 10.9985 22.0003 11.1996 21.9245 11.3823Z"
        fill="currentColor"
      />
    </svg>
  );
};
const EditGroupNameModal: FC<{
  name: string;
  id: string;
  close: () => void;
  resolve: (value: string) => void;
}> = (props) => {
  const t = useT();
  const { close, name, id, resolve } = props;
  const fetch = useFetch();
  const toaster = useToaster();
  const [groupName, setGroupName] = useState<string>(name);
  const save = useCallback(async () => {
    const response = await fetch(`/integrations/customers/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ name: groupName }),
    });
    if (!response.ok) {
      const { message } = await response.json().catch(() => ({} as any));
      toaster.show(
        (Array.isArray(message) ? message[0] : message) ||
          t('could_not_save_group', 'Could not save the group.'),
        'warning'
      );
      return;
    }
    resolve(groupName);
    close();
  }, [groupName, id]);
  return (
    <div>
      <Input
        name="name"
        disableForm={true}
        label={t('group_name', 'Name')}
        value={groupName}
        onChange={(e) => setGroupName(e.target.value)}
      />
      <Button onClick={save} className="mt-[16px]">
        {t('save', 'Save')}
      </Button>
    </div>
  );
};

const EditPencil = () => {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
    >
      <path
        d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export const MenuGroupComponent: FC<
  MenuComponentInterface & {
    changeItemGroup: (id: string, group: string) => void;
    // label the "No client" group when other client folders exist
    showHeader?: boolean;
    group: {
      id: string;
      name: string;
      values: Array<
        Integration & {
          identifier: string;
          changeProfilePicture: boolean;
          changeNickName: boolean;
        }
      >;
    };
  }
> = (props) => {
  const {
    group,
    mutate,
    update,
    continueIntegration,
    totalNonDisabledChannels,
    refreshChannel,
    changeItemGroup,
    collapsed,
    showHeader,
  } = props;
  const t = useT();
  const modals = useModals();
  const toaster = useToaster();
  const [isOpen, setIsOpen] = useState(
    !!+(localStorage.getItem((group.id || 'none') + '_isOpen') || '1')
  );
  const editGroupName = useCallback(
    async (e: any) => {
      e.stopPropagation();
      const val: string | undefined = await new Promise((resolve) => {
        modals.openModal({
          title: t('edit_group_name', 'Edit group name'),
          onClose: () => resolve(undefined),
          children: (close) => (
            <EditGroupNameModal
              name={group.name}
              id={group.id}
              close={close}
              resolve={resolve}
            />
          ),
        });
      });
      if (!val) {
        return;
      }
      await mutate();
      toaster.show(t('group_updated', 'Group Updated'), 'success');
    },
    [group.name, group.id, mutate, modals, t]
  );
  const changeOpenClose = useCallback(
    (e: any) => {
      setIsOpen(!isOpen);
      localStorage.setItem((group.id || 'none') + '_isOpen', isOpen ? '0' : '1');
      e.stopPropagation();
    },
    [isOpen]
  );
  const calendar = useCalendar();
  const shareForReview = useShareForReview();
  const showing = !!group.id && calendar.customer === group.id;
  const toggleCalendar = useCallback(
    (e: any) => {
      e.stopPropagation();
      calendar.setFilters({
        startDate: calendar.startDate,
        endDate: calendar.endDate,
        display: calendar.display as 'day' | 'week' | 'month' | 'list',
        customer: showing ? '' : group.id,
      });
    },
    [calendar, showing, group.id]
  );
  const [collectedProps, drop] = useDrop(() => ({
    accept: 'menu',
    drop: (
      item: {
        id: string;
      },
      monitor
    ) => {
      changeItemGroup(item.id, group.id);
    },
    collect: (monitor) => ({
      isOver: !!monitor.isOver(),
    }),
  }));
  const color = clientColor(group.id);
  const label = group.name || t('no_client', 'No client');
  return (
    <div
      className={clsx(
        'flex flex-col relative rounded-[12px] transition-colors',
        // each client is its own box, washed with its colour
        (!!group.name || showHeader) &&
          !collapsed &&
          'border border-newBorder bg-newBgColor/40 p-[4px]',
        collectedProps.isOver && 'bg-boxHover ring-2 ring-dashed ring-newTableTextFocused/60'
      )}
      style={
        (!!group.name || showHeader) && !collapsed
          ? group.name && color
            ? // a light wash of the client's colour, so boxes next to each
              // other read as different clients
              { backgroundImage: clientWash(color, 9) }
            : undefined
          : undefined
      }
      // @ts-ignore
      ref={drop}
    >
      {(!!group.name || showHeader) && (
        <div
          role="button"
          tabIndex={0}
          aria-expanded={isOpen}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && changeOpenClose(e)}
          className={clsx(
            'flex items-center gap-[8px] h-[32px] px-[6px] rounded-[8px] cursor-pointer group/folder select-none transition-colors',
            collapsed && 'justify-center',
            showing ? 'bg-boxHover' : 'hover:bg-boxHover'
          )}
          // the client's name row is a shade deeper than its box
          style={
            group.name && color && !collapsed
              ? { backgroundImage: clientWash(color, 16) }
              : undefined
          }
          onClick={changeOpenClose}
          {...(collapsed
            ? {
                'data-tooltip-id': 'tooltip',
                'data-tooltip-content': `${label} (${group.values.length})`,
              }
            : {})}
        >
          {!collapsed && (
            <span className="text-textItemBlur w-[12px] flex justify-center">
              <OpenClose isOpen={isOpen} />
            </span>
          )}
          {group.name ? (
            <span
              className="w-[20px] h-[20px] min-w-[20px] rounded-[6px] flex items-center justify-center text-[9px] font-[700] tracking-[0.02em] text-white"
              style={{ backgroundColor: color }}
            >
              {clientInitials(group.name)}
            </span>
          ) : (
            <span className="w-[20px] h-[20px] min-w-[20px] rounded-[6px] flex items-center justify-center border border-dashed border-textItemBlur text-textItemBlur text-[11px]">
              ?
            </span>
          )}
          {!collapsed && (
            <>
              <span
                className={clsx(
                  'flex-1 min-w-0 truncate text-[13px] font-[600] text-newTextColor',
                  !group.name && '!text-textItemBlur font-[500]'
                )}
              >
                {label}
              </span>
              {!!group.id && (
                <button
                  type="button"
                  onClick={toggleCalendar}
                  aria-pressed={showing}
                  data-tooltip-id="tooltip"
                  data-tooltip-content={
                    showing
                      ? t('show_all_clients', 'Show all clients on the calendar')
                      : t('show_only_client', 'Show only this client on the calendar')
                  }
                  className={clsx(
                    'w-[22px] h-[22px] rounded-[6px] items-center justify-center',
                    showing
                      ? 'flex bg-boxFocused text-textItemFocused'
                      : 'hidden group-hover/folder:flex text-textItemBlur hover:text-newTextColor hover:bg-newBgColor'
                  )}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="M3 5h18l-7 8.5V19l-4 2v-7.5L3 5Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
                  </svg>
                </button>
              )}
              {!!group.name && (
                <button
                  type="button"
                  className="hidden group-hover/folder:flex w-[22px] h-[22px] rounded-[6px] items-center justify-center text-textItemBlur hover:text-newTextColor hover:bg-newBgColor"
                  onClick={editGroupName}
                  data-tooltip-id="tooltip"
                  data-tooltip-content={t('edit_group_name', 'Edit group name')}
                >
                  <EditPencil />
                </button>
              )}
              {!!group.id && (
                <button
                  type="button"
                  className="hidden group-hover/folder:flex w-[22px] h-[22px] rounded-[6px] items-center justify-center text-textItemBlur hover:text-newTextColor hover:bg-newBgColor"
                  onClick={(e) => {
                    e.stopPropagation();
                    shareForReview(group.id);
                  }}
                  aria-label={t('share_for_review', 'Share for review')}
                  data-tooltip-id="tooltip"
                  data-tooltip-content={t('share_for_review', 'Share for review')}
                >
                  <ShareIcon size={14} />
                </button>
              )}
              <span className="min-w-[20px] h-[18px] px-[4px] text-[11px] font-[500] tabular-nums text-textItemBlur flex items-center justify-end group-hover/folder:hidden">
                {group.values.length}
              </span>
            </>
          )}
        </div>
      )}
      {!isOpen && !collapsed && (
        <div
          className="flex -space-x-[6px] rtl:space-x-reverse ps-[32px] pt-[2px] pb-[6px] cursor-pointer"
          onClick={changeOpenClose}
        >
          {group.values.slice(0, 6).map((integration) => (
            <ImageWithFallback
              key={integration.id}
              fallbackSrc={'/no-picture.jpg'}
              src={integration.picture || '/no-picture.jpg'}
              className="rounded-full border-2 border-newBgColorInner"
              alt={integration.name}
              width={20}
              height={20}
            />
          ))}
          {group.values.length > 6 && (
            <span className="w-[20px] h-[20px] rounded-full bg-newBgLineColor border-2 border-newBgColorInner text-[9px] font-[600] text-textItemBlur flex items-center justify-center">
              +{group.values.length - 6}
            </span>
          )}
        </div>
      )}
      <div
        className={clsx(
          'gap-[1px] flex flex-col relative pt-[4px]',
          (!!group.name || showHeader) && !collapsed && 'mt-[4px] border-t border-newBorder',
          !isOpen && 'hidden'
        )}
      >
        {group.values.map((integration) => (
          <MenuComponent
            collapsed={collapsed}
            key={integration.id}
            integration={integration}
            mutate={mutate}
            continueIntegration={continueIntegration}
            update={update}
            refreshChannel={refreshChannel}
            totalNonDisabledChannels={totalNonDisabledChannels}
          />
        ))}
      </div>
    </div>
  );
};
export const MenuComponent: FC<
  MenuComponentInterface & {
    integration: Integration & {
      identifier: string;
      changeProfilePicture: boolean;
      changeNickName: boolean;
      refreshNeeded?: boolean;
    };
  }
> = (props) => {
  const {
    totalNonDisabledChannels,
    continueIntegration,
    refreshChannel,
    mutate,
    update,
    integration,
    collapsed,
  } = props;
  const user = useUser();
  const t = useT();
  const [collected, drag, dragPreview] = useDrag(() => ({
    type: 'menu',
    item: {
      id: integration.id,
    },
  }));
  return (
    <div
      // @ts-ignore
      ref={dragPreview}
      {...(integration.refreshNeeded && {
        onClick: refreshChannel(integration),
        'data-tooltip-id': 'tooltip',
        'data-tooltip-content': t(
          'channel_disconnected_click_to_reconnect',
          'Channel disconnected, click to reconnect.'
        ),
      })}
      {...(collapsed
        ? {
            'data-tooltip-id': 'tooltip',
            'data-tooltip-content': integration.name,
          }
        : {})}
      className={clsx(
        'flex gap-[10px] group-[.sidebar]:gap-[2px] items-center h-[36px] px-[6px] group-[.sidebar]:px-[4px] rounded-[8px] text-[13px] font-[500] text-newTextColor bg-newBgColorInner hover:bg-boxHover group/profile transition-colors',
        integration.refreshNeeded && 'cursor-pointer'
      )}
    >
      <div
        className={clsx(
          'relative flex justify-center items-center shrink-0',
          isBrandMark(integration.identifier)
            ? 'isolate'
            : integration.disabled && 'opacity-50'
        )}
      >
        {(integration.inBetweenSteps || integration.refreshNeeded) && (
          <div
            className="absolute start-0 top-0 w-[28px] h-[28px] cursor-pointer"
            onClick={
              integration.refreshNeeded
                ? undefined
                : continueIntegration(integration)
            }
          >
            <div className="bg-red-500 text-white w-[13px] h-[13px] rounded-full -start-[5px] -top-[4px] absolute z-[200] text-[9px] flex justify-center items-center">
              !
            </div>
            <div className="bg-primary/60 w-[28px] h-[28px] start-0 top-0 absolute rounded-full z-[199]" />
          </div>
        )}
        <ImageWithFallback
          fallbackSrc={'/no-picture.jpg'}
          src={integration.picture || '/no-picture.jpg'}
          className={clsx(
            'rounded-full min-w-[28px] min-h-[28px] object-cover',
            isBrandMark(integration.identifier) &&
              integration.disabled &&
              'opacity-50'
          )}
          alt={integration.identifier}
          width={28}
          height={28}
        />
        {/* a brand mark stays above the reconnect overlay (z-[199]), the
            wrapper is isolated so it stays under the tooltips, and it hangs a
            little off the corner to hide less of the picture */}
        {/* YouTube's own mark can't be shrunk under 20px or cover the
            picture, it sits at the end of the row instead (see below) */}
        {(!isBrandMark(integration.identifier) || collapsed) && (
        <PlatformIcon
            identifier={integration.identifier}
            size={14}
            inactive={integration.disabled}
            channel={
              integration.refreshNeeded || integration.inBetweenSteps
                ? undefined
                : integration.internalId
            }
            className="absolute -bottom-[3px] -end-[4px]"
            iconClassName="z-10 rounded-full ring-2 ring-newBgColorInner group-hover/profile:ring-boxHover"
            markClassName="z-[201] -mb-[5px] -me-[3px] transition-all bg-newBgColorInner group-hover/profile:bg-boxHover"
          />
        )}
      </div>
      <div
        // @ts-ignore
        ref={drag}
        {...(integration.disabled &&
        totalNonDisabledChannels === user?.totalChannels
          ? {
              'data-tooltip-id': 'tooltip',
              'data-tooltip-content': t(
                'channel_disabled_upgrade_plan',
                'This channel is disabled, please upgrade your plan to enable it.'
              ),
            }
          : {})}
        role="Handle"
        className={clsx(
          'group-[.sidebar]:hidden flex-1 whitespace-nowrap text-ellipsis overflow-hidden cursor-move',
          integration.disabled && 'opacity-50'
        )}
      >
        {integration.name}
      </div>
      {isBrandMark(integration.identifier) && !collapsed && (
        <PlatformIcon
          identifier={integration.identifier}
          size={14}
          inactive={integration.disabled}
          channel={
            integration.refreshNeeded || integration.inBetweenSteps
              ? undefined
              : integration.internalId
          }
          className="group-[.sidebar]:hidden"
        />
      )}
      <Menu
        canChangeProfilePicture={integration.changeProfilePicture}
        canChangeNickName={integration.changeNickName}
        refreshChannel={refreshChannel}
        mutate={mutate}
        onChange={update}
        id={integration.id}
        canEnable={
          user?.totalChannels! > totalNonDisabledChannels &&
          integration.disabled
        }
        canDisable={!integration.disabled}
      />
    </div>
  );
};
export const LaunchesComponent = () => {
  const fetch = useFetch();
  const user = useUser();
  const { billingEnabled } = useVariables();
  const router = useRouter();
  const search = useSearchParams();
  const toast = useToaster();
  const fireEvents = useFireEvents();
  const t = useT();
  const modal = useModals();
  const [reload, setReload] = useState(false);
  const [collapseMenu, setCollapseMenu] = useCookie('collapseMenu', '0');
  const [channelsOpen, setChannelsOpen] = useState(false);
  const { isLoading, data: integrations, mutate } = useIntegrationList();

  const totalNonDisabledChannels = useMemo(() => {
    return (
      integrations?.filter((integration: any) => !integration.disabled)
        ?.length || 0
    );
  }, [integrations]);
  const changeItemGroup = useCallback(
    async (id: string, group: string) => {
      mutate(
        integrations.map((integration: any) => {
          if (integration.id === id) {
            return {
              ...integration,
              customer: {
                id: group,
              },
            };
          }
          return integration;
        }),
        false
      );
      await fetch(`/integrations/${id}/group`, {
        method: 'PUT',
        body: JSON.stringify({
          group,
        }),
      });
      mutate();
    },
    [integrations]
  );
  const sortedIntegrations = useMemo(() => {
    return orderBy(
      integrations,
      ['type', 'disabled', 'identifier'],
      ['desc', 'asc', 'asc']
    );
  }, [integrations]);
  const [channelSearch, setChannelSearch] = useState('');
  const menuIntegrations = useMemo(() => {
    const q = channelSearch.trim().toLowerCase();
    const list = q
      ? sortedIntegrations.filter(
          (p: any) =>
            p?.name?.toLowerCase().includes(q) ||
            p?.customer?.name?.toLowerCase().includes(q) ||
            p?.identifier?.toLowerCase().includes(q)
        )
      : sortedIntegrations;
    return orderBy(
      Object.values(
        groupBy(list, (o) => o?.customer?.id || '')
      ).map((p) => ({
        name: (p[0].customer?.name || '') as string,
        id: (p[0].customer?.id || '') as string,
        isEmpty: p.length === 0,
        values: orderBy(
          p,
          ['type', 'disabled', 'identifier'],
          ['desc', 'asc', 'asc']
        ),
      })),
      // client folders A-Z, channels without a client last
      [(p) => (p.id ? 0 : 1), (p) => p.name.toLowerCase()],
      ['asc', 'asc']
    );
  }, [sortedIntegrations, channelSearch]);
  const update = useCallback(async (shouldReload: boolean) => {
    if (shouldReload) {
      setReload(true);
    }
    await mutate();
    if (shouldReload) {
      setReload(false);
    }
  }, []);
  // "Add channel" of the command palette
  const addProvider = useAddProvider(() => update(true));
  useCalendarCommandListener('add-channel', addProvider);
  const continueIntegration = useCallback(
    (integration: any) => async () => {
      router.push(
        `/launches?added=${integration.identifier}&continue=${integration.id}`
      );
    },
    []
  );
  const extensionConnect = useExtensionConnect();
  const refreshChannel = useCallback(
    (
        integration: Integration & {
          identifier: string;
          isCustomFields?: boolean;
          isChromeExtension?: boolean;
          customFields?: any[];
        }
      ) =>
      async () => {
        // Custom-fields providers (Bluesky, etc.) have no OAuth URL to redirect
        // to: reconnect by re-entering the credentials, like the menu does.
        if (integration.isCustomFields) {
          modal.openModal({
            title: t('custom_url', 'Custom URL'),
            withCloseButton: false,
            classNames: {
              modal: 'md',
            },
            children: (
              <CustomVariables
                identifier={integration.identifier}
                gotoUrl={(url: string) => router.push(url)}
                variables={integration.customFields || []}
              />
            ),
          });
          return;
        }

        if (integration.isChromeExtension) {
          await extensionConnect(integration.identifier, {
            refresh: integration.internalId,
          });
          return;
        }

        const { url, message } = await (
          await fetch(
            `/integrations/social/${integration.identifier}?refresh=${integration.internalId}`,
            {
              method: 'GET',
            }
          )
        ).json();
        if (!url) {
          // like a platform whose keys were removed from the server
          toast.show(
            typeof message === 'string'
              ? message
              : t(
                  'could_not_connect_to_platform',
                  'Could not connect to the platform'
                ),
            'warning'
          );
          return;
        }
        window.location.href = url;
      },
    []
  );
  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    if (search.get('msg')) {
      toast.show(search.get('msg')!, 'success');
      window?.opener?.postMessage(
        {
          msg: search.get('msg')!,
          success: false,
        },
        '*'
      );
    }
    if (search.get('added')) {
      fireEvents('channel_added');
      window?.opener?.postMessage(
        {
          msg: t('channel_added', 'Channel added'),
          success: true,
        },
        '*'
      );
    }
    if (window.opener) {
      window.close();
    }
  }, []);
  // the post editor is downloaded once the calendar is up, so opening a post
  // doesn't wait for it
  useEffect(() => {
    if (isLoading) {
      return;
    }
    const timeout = setTimeout(preloadAddEditModal, 2000);
    return () => clearTimeout(timeout);
  }, [isLoading]);

  // the calendar's provider is mounted while the channels load too, so the
  // posts are requested together with the channels instead of after them
  if (isLoading || reload) {
    return (
      <CalendarWeekProvider integrations={sortedIntegrations}>
        <div className="bg-newBgColorInner p-[20px] flex flex-1 flex-col gap-[15px] transition-all items-center justify-center">
          <LoadingComponent />
        </div>
      </CalendarWeekProvider>
    );
  }

  // @ts-ignore
  return (
    <CalendarWeekProvider integrations={sortedIntegrations}>
    <DNDProvider>
      <Onboarding />
      <ChannelsAfterPayment integrations={integrations} />
      <HubspotInstalled />
        {channelsOpen && (
          <div
            className="hidden mobile:block fixed inset-0 bg-newBackdrop opacity-60 z-[149]"
            onClick={() => setChannelsOpen(false)}
          />
        )}
        <div
          className={clsx(
            'flex relative flex-col',
            collapseMenu === '1' && !channelsOpen
              ? 'group sidebar w-[88px]'
              : 'w-[260px]',
            channelsOpen
              ? 'mobile:fixed mobile:inset-x-0 mobile:bottom-0 mobile:z-[150] mobile:w-full mobile:max-h-[80vh] mobile:rounded-t-[16px] mobile:overflow-hidden'
              : 'mobile:hidden'
          )}
        >
          <div
            className={clsx(
              'mix-dark text-newTextColor bg-newBgColorInner px-[14px] pt-[16px] pb-[12px] group-[.sidebar]:px-[12px] flex flex-col gap-[14px] transition-all absolute start-0 top-0 w-full h-full mobile:static mobile:h-auto mobile:max-h-[80vh] mobile:pb-[80px] overflow-x-hidden overflow-y-auto scrollbar scrollbar-thumb-fifth scrollbar-track-newBgColor'
            )}
          >
            <div className="flex items-center gap-[8px] min-h-[32px] group-[.sidebar]:justify-center">
              <h2 className="group-[.sidebar]:hidden flex-1 min-w-0 flex items-center gap-[8px] font-heading text-[15px] font-[600] text-newTextColor">
                <span className="truncate">{t('channels')}</span>
                {sortedIntegrations.length > 0 && (
                  <span className="h-[20px] min-w-[20px] px-[6px] rounded-full bg-newBgLineColor text-[11px] font-[600] tabular-nums text-textItemBlur flex items-center justify-center">
                    {sortedIntegrations.length}
                  </span>
                )}
              </h2>
              <button
                type="button"
                onClick={() => setChannelsOpen(false)}
                aria-label={t('close', 'Close')}
                className="hidden mobile:flex w-[32px] h-[32px] rounded-[8px] items-center justify-center text-textItemBlur hover:text-newTextColor hover:bg-boxHover"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="12"
                  height="12"
                  viewBox="0 0 12 12"
                  fill="none"
                >
                  <path
                    d="M1 1L11 11M11 1L1 11"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
              <button
                type="button"
                onClick={() =>
                  setCollapseMenu(collapseMenu === '1' ? '0' : '1')
                }
                aria-label={t('collapse', 'Collapse')}
                data-tooltip-id="tooltip"
                data-tooltip-content={
                  collapseMenu === '1'
                    ? t('expand', 'Expand')
                    : t('collapse', 'Collapse')
                }
                className="mobile:hidden w-[32px] h-[32px] rounded-[8px] flex items-center justify-center text-textItemBlur hover:text-newTextColor hover:bg-boxHover"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  className="rtl:rotate-180 group-[.sidebar]:rotate-180 transition-transform"
                >
                  <rect
                    x="3"
                    y="4"
                    width="18"
                    height="16"
                    rx="3"
                    stroke="currentColor"
                    strokeWidth="1.7"
                  />
                  <path
                    d="M9 4v16M15.5 10l-2 2 2 2"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            </div>
            <div className="flex flex-col gap-[8px]">
              {sortedIntegrations?.length > 0 && (
                <div className="flex mobile:hidden">
                  <NewPost />
                </div>
              )}
              <div className="flex gap-[6px] group-[.sidebar]:flex-col">
                <AddProviderButton update={() => update(true)} />
                {sortedIntegrations?.length > 0 &&
                  user?.tier?.ai &&
                  billingEnabled && (
                    <div className="flex mobile:hidden">
                      <GeneratorComponent />
                    </div>
                  )}
              </div>
              {sortedIntegrations?.length > 0 && (
                <div className="flex mobile:hidden">
                  <CsvActions />
                </div>
              )}
            </div>
            {sortedIntegrations.length > 6 &&
              (collapseMenu === '0' || channelsOpen) && (
                <div className="relative">
                  <svg className="absolute start-[11px] top-1/2 -translate-y-1/2 text-textItemBlur pointer-events-none" width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
                    <path d="m20 20-3.5-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                  <input
                    id="channel-search"
                    type="search"
                    value={channelSearch}
                    onChange={(e) => setChannelSearch(e.target.value)}
                    onKeyDown={(e) => e.key === 'Escape' && setChannelSearch('')}
                    placeholder={t('search_channels', 'Search channels')}
                    aria-label={t('search_channels', 'Search channels')}
                    className="w-full h-[34px] ps-[32px] pe-[10px] rounded-[8px] bg-newBgColor border border-newBorder text-[13px] text-newTextColor placeholder:text-textItemBlur outline-none transition-colors focus-visible:border-btnPrimary focus-visible:ring-[3px] focus-visible:ring-btnPrimary/20"
                  />
                </div>
              )}
            <div className="gap-[10px] flex flex-col select-none flex-1">
              {!!channelSearch && menuIntegrations.length === 0 && (
                <div className="text-[13px] text-textItemBlur text-center py-[16px]">
                  {t('no_channels_match', 'No channels match your search')}
                </div>
              )}
              {sortedIntegrations.length === 0 &&
                (collapseMenu === '0' || channelsOpen) && (
                  <div className="flex-1 max-h-[360px] justify-center items-center flex py-[24px]">
                    <div className="flex flex-col items-center gap-[8px] text-center max-w-[210px]">
                      <div className="w-[40px] h-[40px] rounded-[10px] bg-newBgLineColor text-textItemBlur flex items-center justify-center mb-[4px]">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                          <path d="M9.5 14.5 14.5 9.5M10.5 6.5l1.3-1.3a4 4 0 0 1 5.7 5.7l-1.3 1.3M13.5 17.5l-1.3 1.3a4 4 0 0 1-5.7-5.7l1.3-1.3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </div>
                      <div className="text-[14px] font-[600] text-newTextColor">
                        {t('no_channels', 'No channels yet')}
                      </div>
                      <div className="text-[13px] text-textItemBlur">
                        {t('connect_your_accounts')}
                      </div>
                    </div>
                  </div>
                )}
              {menuIntegrations.map((menu) => (
                <MenuGroupComponent
                  collapsed={collapseMenu === '1' && !channelsOpen}
                  changeItemGroup={changeItemGroup}
                  key={menu.id || 'none'}
                  showHeader={menuIntegrations.length > 1}
                  group={menu}
                  mutate={mutate}
                  continueIntegration={continueIntegration}
                  update={update}
                  refreshChannel={refreshChannel}
                  totalNonDisabledChannels={totalNonDisabledChannels}
                />
              ))}
            </div>
            <div className="text-center flex flex-col text-[11px] text-textItemBlur empty:hidden mobile:hidden">
              {billingEnabled && user?.isLifetime && (
                <div>{capitalize(user?.tier?.current || '')} tier</div>
              )}
            </div>
          </div>
        </div>
        <div className="bg-newBgColorInner flex-1 min-w-0 flex-col flex px-[24px] pt-[20px] pb-[24px] mobile:p-[16px] gap-[16px] mobile:gap-[12px] mobile:min-h-[600px]">
          <div className="hidden mobile:flex gap-[8px]">
            <button
              type="button"
              onClick={() => setChannelsOpen(true)}
              className="h-[40px] px-[10px] bg-btnSimple text-btnText border border-newBorder rounded-[10px] flex items-center gap-[8px] select-none hover:bg-boxHover"
            >
              <div className="flex -space-x-[8px] rtl:space-x-reverse">
                {sortedIntegrations.slice(0, 3).map((integration: any) => (
                  <ImageWithFallback
                    key={integration.id}
                    fallbackSrc={`/icons/platforms/${integration.identifier}.png`}
                    src={
                      integration.picture ||
                      `/icons/platforms/${integration.identifier}.png`
                    }
                    className="rounded-full border-2 border-btnSimple"
                    alt={integration.identifier}
                    width={24}
                    height={24}
                  />
                ))}
              </div>
              <div className="text-[13px] font-[600]">
                {sortedIntegrations.length || t('channels')}
              </div>
            </button>
            {sortedIntegrations?.length > 0 ? (
              <>
                <NewPost />
                {user?.tier?.ai && billingEnabled && <GeneratorComponent />}
                <CsvActions iconOnly />
              </>
            ) : (
              <div className="flex-1">
                <AddProviderButton update={() => update(true)} />
              </div>
            )}
          </div>
          <div className="flex items-start gap-[8px]">
            <div className="flex-1 min-w-0">
              <Filters />
            </div>
            {sortedIntegrations.length > 0 && <ShareForReviewButton />}
          </div>
          <div className="flex-1 flex">
            <Calendar />
          </div>
        </div>
    </DNDProvider>
    </CalendarWeekProvider>
  );
};
