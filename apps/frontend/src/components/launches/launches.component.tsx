'use client';

import {
  AddProviderButton,
  useAddProvider,
} from '@gitroom/frontend/components/launches/add.provider.component';
import { FC, useCallback, useEffect, useMemo, useState } from 'react';
import { capitalize, groupBy, orderBy } from 'lodash';
import {
  CalendarWeekProvider,
  useCalendar,
} from '@gitroom/frontend/components/launches/calendar.context';
import {
  ChannelBrandMark,
  ChannelPicture,
  channelRowClass,
  ChannelsPanelTitle,
  channelsPanelClass,
  ChannelsSearch,
  ClientFolder,
  NoChannelsMatch,
} from '@gitroom/frontend/components/launches/channels.panel';
import { Filters } from '@gitroom/frontend/components/launches/filters';
import {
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
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useFireEvents } from '@gitroom/helpers/utils/use.fire.events';
import { Calendar } from './calendar';
import { useDrag, useDrop } from 'react-dnd';
import { DNDProvider } from '@gitroom/frontend/components/launches/helpers/dnd.provider';
import { GeneratorComponent } from './generator/generator';
import { useVariables } from '@gitroom/react/helpers/variable.context';
import { NewPost } from '@gitroom/frontend/components/launches/new.post';
import { preloadAddEditModal } from '@gitroom/frontend/components/new-launch/add.edit.modal.client';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useIntegrationList } from '@gitroom/frontend/components/launches/helpers/use.integration.list';
import useCookie from 'react-use-cookie';
import { Onboarding } from '@gitroom/frontend/components/onboarding/onboarding';
import { ChannelsAfterPayment } from '@gitroom/frontend/components/layout/check.payment';
import { HubspotInstalled } from '@gitroom/frontend/components/launches/hubspot.installed';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import { useReconnectChannel } from '@gitroom/frontend/components/layout/use.reconnect.channel';
import { Input } from '@gitroom/react/form/input';
import { Button } from '@gitroom/react/form/button';
import { useCalendarCommandListener } from '@gitroom/frontend/components/launches/helpers/use.calendar.command';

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
          t('could_not_save_client', 'Could not save the client.'),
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
          title: t('rename_client', 'Rename client'),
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
      toaster.show(t('client_updated', 'Client updated'), 'success');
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
      // dropped on the client it already has
      if (group.values.some((p) => p.id === item.id)) {
        return;
      }
      changeItemGroup(item.id, group.id);
    },
    collect: (monitor) => ({
      isOver: !!monitor.isOver(),
    }),
  }), [group, changeItemGroup]);
  return (
    <ClientFolder
      id={group.id}
      name={group.name}
      channels={group.values}
      header={!!group.name || !!showHeader}
      collapsed={collapsed}
      isOpen={isOpen}
      onToggle={changeOpenClose}
      highlight={showing}
      className={
        collectedProps.isOver
          ? 'bg-boxHover ring-2 ring-dashed ring-newTableTextFocused'
          : undefined
      }
      // @ts-ignore
      boxRef={drop}
      actions={
        <>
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
              data-tooltip-content={t('rename_client', 'Rename client')}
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
        </>
      }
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
    </ClientFolder>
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
        channelRowClass,
        'font-[500] text-newTextColor hover:bg-boxHover',
        integration.refreshNeeded && 'cursor-pointer'
      )}
    >
      <ChannelPicture
        integration={integration}
        collapsed={collapsed}
        linkMark={true}
        onContinue={continueIntegration(integration)}
      />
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
      <ChannelBrandMark
        integration={integration}
        collapsed={collapsed}
        linkMark={true}
      />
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
  const reconnect = useReconnectChannel();
  const refreshChannel = useCallback(
    (
        integration: Integration & {
          identifier: string;
          isCustomFields?: boolean;
          isChromeExtension?: boolean;
          customFields?: any[];
        }
      ) =>
      () =>
        reconnect(integration),
    [reconnect]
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
              channelsPanelClass,
              'mobile:max-h-[80vh] mobile:pb-[80px]'
            )}
          >
            <ChannelsPanelTitle
              count={sortedIntegrations.length}
              collapsed={collapseMenu === '1'}
              onCollapse={() =>
                setCollapseMenu(collapseMenu === '1' ? '0' : '1')
              }
            >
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
            </ChannelsPanelTitle>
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
            </div>
            {sortedIntegrations.length > 6 &&
              (collapseMenu === '0' || channelsOpen) && (
                <ChannelsSearch
                  value={channelSearch}
                  onChange={setChannelSearch}
                />
              )}
            <div className="gap-[16px] flex flex-col select-none flex-1">
              {!!channelSearch && menuIntegrations.length === 0 && (
                <NoChannelsMatch />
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
              className="h-[40px] px-[10px] bg-btnSimple text-btnText border border-btnBorder rounded-[10px] flex items-center gap-[8px] select-none hover:bg-btnHover"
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
              </>
            ) : (
              <div className="flex-1">
                <AddProviderButton update={() => update(true)} />
              </div>
            )}
          </div>
          <Filters />
          <div className="flex-1 flex">
            <Calendar />
          </div>
        </div>
    </DNDProvider>
    </CalendarWeekProvider>
  );
};
