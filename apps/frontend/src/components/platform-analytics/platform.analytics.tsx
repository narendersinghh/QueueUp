'use client';

import useSWR from 'swr';
import { FC, useCallback, useId, useMemo, useState } from 'react';
import { groupBy, orderBy, uniqBy } from 'lodash';
import clsx from 'clsx';
import ImageWithFallback from '@gitroom/react/helpers/image.with.fallback';
import { PlatformIcon } from '@gitroom/frontend/components/ui/platform.icon.component';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { RenderAnalytics } from '@gitroom/frontend/components/platform-analytics/render.analytics';
import dayjs from 'dayjs';
import { Button } from '@gitroom/react/form/button';
import { useRouter, useSearchParams } from 'next/navigation';
import { useIntegrationList } from '@gitroom/frontend/components/launches/helpers/use.integration.list';
import { LoadFailed } from '@gitroom/frontend/components/logs/logs.ui';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import useCookie from 'react-use-cookie';
import { useClientReportModal } from '@gitroom/frontend/components/reports/client.report.modal';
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
import { LoadingComponent } from '@gitroom/frontend/components/layout/loading';

// Every provider with channel analytics, for the empty state
const useAnalyticsProviders = (enabled: boolean) => {
  const fetch = useFetch();
  const load = useCallback(async () => {
    return (await (await fetch('/integrations')).json()).social.filter(
      (p: any) => p.analyticsDays?.length
    );
  }, []);
  return useSWR(enabled ? 'analytics-providers' : null, load, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    fallbackData: [],
  });
};

// the same channel and period after a reload, and in a link to a colleague
const keepInAddress = (name: string, value: string) => {
  const url = new URL(window.location.href);
  url.searchParams.set(name, value);
  window.history.replaceState(window.history.state, '', url.toString());
};

// A channel of the list
const ChannelRow: FC<{
  integration: any;
  active: boolean;
  collapsed: boolean;
  onSelect: (integration: any) => void;
}> = ({ integration, active, collapsed, onSelect }) => (
  <button
    type="button"
    aria-pressed={active}
    onClick={() => onSelect(integration)}
    {...(collapsed
      ? {
          'data-tooltip-id': 'tooltip',
          'data-tooltip-content': integration.name,
        }
      : { title: integration.name })}
    className={clsx(
      channelRowClass,
      'relative shrink-0 text-start group-[.sidebar]:justify-center mobile:pe-[12px] mobile:rounded-full mobile:border',
      active
        ? 'bg-boxFocused text-textItemFocused font-[600] mobile:border-transparent'
        : 'text-newTextColor font-[500] hover:bg-boxHover mobile:border-newBorder'
    )}
  >
    {active && (
      <span className="absolute start-[-9px] group-[.sidebar]:start-[-12px] top-[8px] bottom-[8px] w-[3px] rounded-e-[3px] bg-brand-yellow mobile:hidden" />
    )}
    <ChannelPicture
      integration={integration}
      collapsed={collapsed}
      active={active}
    />
    <div
      className={clsx(
        'group-[.sidebar]:hidden flex-1 min-w-0 truncate mobile:flex-none mobile:max-w-[160px]',
        integration.disabled && 'opacity-50'
      )}
    >
      {integration.name}
    </div>
    <ChannelBrandMark integration={integration} collapsed={collapsed} />
  </button>
);

// The channels of a client, the same folder as in the calendar. On phones the
// channels are one row, the client is a label in it.
const AnalyticsFolder: FC<{
  client: { id: string; name: string; channels: any[] };
  header: boolean;
  collapsed: boolean;
  current?: string;
  onSelect: (integration: any) => void;
}> = ({ client, header, collapsed, current, onSelect }) => {
  const storage = `analytics_${client.id || 'none'}_isOpen`;
  const [isOpen, setIsOpen] = useState(
    () => localStorage.getItem(storage) !== '0'
  );
  const toggle = useCallback(() => {
    localStorage.setItem(storage, isOpen ? '0' : '1');
    setIsOpen(!isOpen);
  }, [isOpen, storage]);

  return (
    <ClientFolder
      id={client.id}
      name={client.name}
      channels={client.channels}
      header={header}
      collapsed={collapsed}
      isOpen={isOpen}
      onToggle={toggle}
      phoneRow={true}
    >
      {client.channels.map((integration) => (
        <ChannelRow
          key={integration.id}
          integration={integration}
          active={current === integration.id}
          collapsed={collapsed}
          onSelect={onSelect}
        />
      ))}
    </ClientFolder>
  );
};

// The channels that are missing in the list, and why
const HiddenChannels: FC<{ channels: any[] }> = ({ channels }) => {
  const t = useT();
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col items-start gap-[6px] text-[12px] leading-[17px] text-textItemBlur group-[.sidebar]:hidden">
      <div>
        {channels.length === 1
          ? t(
              'analytics_one_hidden_channel',
              '1 channel is not shown: its platform shares no numbers with QueueUp.'
            )
          : t(
              'analytics_hidden_channels',
              '{{total}} channels are not shown: their platforms share no numbers with QueueUp.',
              { total: channels.length }
            )}
      </div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className={quietLink}
      >
        {open
          ? t('analytics_hide_names', 'Hide the names')
          : t('analytics_show_names', 'Show the names')}
      </button>
      <ul id={id} hidden={!open} className="self-stretch">
        {channels.map((p) => (
          <li key={p.id} className="truncate" title={p.name}>
            {[p.customer?.name, p.name].filter(Boolean).join(' · ')}
          </li>
        ))}
      </ul>
    </div>
  );
};

const quietLink =
  'min-h-[24px] text-start text-[13px] font-[500] text-newTableTextFocused hover:underline underline-offset-2 rounded-[4px]';

export const PlatformAnalytics = () => {
  const t = useT();
  const router = useRouter();

  const search = useSearchParams();
  const [current, setCurrent] = useState(search.get('channel') || undefined);
  const [key, setKey] = useState(Number(search.get('days')) || 7);
  const [refresh, setRefresh] = useState(false);
  const [collapseMenu, setCollapseMenu] = useCookie('collapseMenu', '0');
  const collapsed = collapseMenu === '1';
  const { data: channels, isLoading, error, mutate } = useIntegrationList();
  const sortedIntegrations = useMemo(() => {
    return orderBy(
      (channels || []).filter((f: any) => f.analyticsDays?.length),
      ['type', 'disabled', 'identifier'],
      ['desc', 'asc', 'asc']
    );
  }, [channels]);
  const hiddenChannels = useMemo(
    () => (channels || []).filter((f: any) => !f.analyticsDays?.length),
    [channels]
  );
  const openReport = useClientReportModal(channels);
  const { data: analyticsProviders } = useAnalyticsProviders(
    !isLoading && !error && !sortedIntegrations.length
  );
  // the client folders, the channels without a client come last
  const clients = useMemo(
    () =>
      orderBy(
        Object.values(
          groupBy(sortedIntegrations, (p: any) => p.customer?.id || '')
        ).map((channels: any[]) => ({
          id: (channels[0].customer?.id || '') as string,
          name: (channels[0].customer?.name || '') as string,
          channels,
        })),
        [(p) => !p.id, (p) => p.name.toLowerCase()],
        ['asc', 'asc']
      ),
    [sortedIntegrations]
  );
  const [channelSearch, setChannelSearch] = useState('');
  const menuClients = useMemo(() => {
    const q = channelSearch.trim().toLowerCase();
    if (!q) {
      return clients;
    }
    return clients
      .map((client) => ({
        ...client,
        channels: client.channels.filter(
          (p: any) =>
            p.name?.toLowerCase().includes(q) ||
            client.name.toLowerCase().includes(q) ||
            p.identifier?.toLowerCase().includes(q)
        ),
      }))
      .filter((client) => client.channels.length);
  }, [clients, channelSearch]);
  const currentIntegration = useMemo(() => {
    const channels = clients.flatMap((p) => p.channels);
    return (
      channels.find((p) => p.id === current) ||
      channels.find((p) => !p.refreshNeeded) ||
      channels[0]
    );
  }, [current, clients]);
  const select = useCallback((integration: any) => {
    setRefresh(true);
    setTimeout(() => {
      setRefresh(false);
    }, 10);
    setCurrent(integration.id);
    keepInAddress('channel', integration.id);
  }, []);
  const selectDays = useCallback((days: number) => {
    setKey(days);
    keepInAddress('days', String(days));
  }, []);
  const options = useMemo(() => {
    if (!currentIntegration) {
      return [];
    }
    // The ranges come from the provider (analyticsDays)
    const days: Record<number, string> = {
      7: t('7_days', '7 Days'),
      30: t('30_days', '30 Days'),
      90: t('90_days', '90 Days'),
    };
    return (currentIntegration.analyticsDays as number[])
      .filter((p) => days[p])
      .map((p) => ({
        key: p,
        value: days[p],
      }));
  }, [currentIntegration]);
  const keys = useMemo(() => {
    if (!currentIntegration) {
      return 7;
    }
    if (options.find((p) => p.key === key)) {
      return key;
    }
    return options[0]?.key;
  }, [key, currentIntegration]);

  // the numbers of the platforms are not all: what was posted is in the report
  const reportLink = (
    <button
      type="button"
      className={quietLink}
      onClick={() => openReport(currentIntegration?.customer?.id || '')}
    >
      {t('analytics_client_report', 'Posts of last month: client report')}
    </button>
  );

  if (isLoading) {
    return (
      <div className="bg-newBgColor flex flex-1 items-center justify-center p-[24px]">
        <LoadingComponent />
      </div>
    );
  }

  if (error && !sortedIntegrations.length) {
    return (
      <div className="bg-newBgColor flex flex-1 items-center justify-center p-[24px]">
        <LoadFailed
          title={t('could_not_load_channels', 'Could not load the channels')}
          onRetry={() => mutate()}
        />
      </div>
    );
  }

  if (!sortedIntegrations.length && !isLoading) {
    return (
      <div className="bg-newBgColor flex flex-1 items-center justify-center p-[24px] mobile:p-[16px]">
        <div className="w-full max-w-[460px] flex flex-col items-center text-center gap-[8px] px-[24px] py-[40px] bg-newBgColorInner border border-newBorder rounded-[12px] shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
          <div className="w-[40px] h-[40px] mb-[8px] rounded-[10px] bg-boxFocused text-textItemFocused flex items-center justify-center">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 3v18h18" />
              <path d="M7 15l4-4 3 3 5-6" />
            </svg>
          </div>
          <div className="font-heading text-[16px] font-[600]">
            {t('can_t_show_analytics_yet', "Can't show analytics yet")}
          </div>
          <div className="text-[14px] text-textItemBlur">
            {(channels || []).length
              ? t(
                  'channels_without_analytics',
                  'The platforms of your channels don’t share their numbers with QueueUp'
                )
              : t(
                  'analytics_add_channel_first',
                  'Add a channel first. Its numbers show here.'
                )}
          </div>
          {!!analyticsProviders.length && (
            <div className="text-[13px] text-textItemBlur">
              {t('supported', 'Supported:')}{' '}
              {uniqBy(
                analyticsProviders.map((p: any) => p.name),
                (p: string) => p.toLowerCase()
              ).join(', ')}
            </div>
          )}
          <Button
            className="mt-[12px]"
            onClick={() => router.push('/launches')}
          >
            {t(
              'go_to_the_calendar_to_add_channels',
              'Go to the calendar to add channels'
            )}
          </Button>
          {!!(channels || []).length && reportLink}
        </div>
      </div>
    );
  }
  return (
    <>
      <div
        className={clsx(
          'flex relative flex-col shrink-0 mobile:w-full',
          collapsed ? 'group sidebar w-[88px]' : 'w-[260px]'
        )}
      >
        <div className={clsx(channelsPanelClass, 'mobile:p-[12px]')}>
          <ChannelsPanelTitle
            className="mobile:hidden"
            count={sortedIntegrations.length}
            collapsed={collapsed}
            onCollapse={() => setCollapseMenu(collapsed ? '0' : '1')}
          />
          {sortedIntegrations.length > 6 && !collapsed && (
            <ChannelsSearch
              className="mobile:hidden"
              value={channelSearch}
              onChange={setChannelSearch}
            />
          )}
          <div className="gap-[16px] flex flex-col select-none mobile:flex-row mobile:gap-[6px] mobile:overflow-x-auto scrollbar scrollbar-thumb-fifth scrollbar-track-newBgColor">
            {!!channelSearch && !menuClients.length && <NoChannelsMatch />}
            {menuClients.map((client) => (
              <AnalyticsFolder
                key={client.id || 'none'}
                client={client}
                // without any client there is nothing to tell apart
                header={menuClients.length > 1 || !!client.id}
                collapsed={collapsed}
                current={currentIntegration?.id}
                onSelect={select}
              />
            ))}
          </div>
          {!!hiddenChannels.length && (
            <HiddenChannels channels={hiddenChannels} />
          )}
        </div>
      </div>
      <div className="bg-newBgColor flex-1 min-w-0 flex flex-col p-[24px] mobile:p-[16px] gap-[24px] overflow-y-auto">
        {!!options.length && (
          <div className="flex-1 flex flex-col gap-[20px] max-w-[1280px] w-full mx-auto">
            <div className="flex items-center justify-between gap-[16px] mobile:flex-col mobile:items-stretch mobile:gap-[12px]">
              <div className="flex items-center gap-[12px] min-w-0">
                <div className="relative shrink-0">
                  <ImageWithFallback
                    fallbackSrc="/no-picture.jpg"
                    src={currentIntegration?.picture || '/no-picture.jpg'}
                    className="rounded-full min-w-[40px] min-h-[40px]"
                    alt={currentIntegration?.identifier}
                    width={40}
                    height={40}
                  />
                  <PlatformIcon
                    identifier={currentIntegration?.identifier}
                    size={18}
                    className="absolute -bottom-[2px] -end-[4px]"
                    iconClassName="z-10 rounded-full border-2 border-newBgColor"
                    markClassName="z-10 bg-newBgColor"
                  />
                </div>
                <div className="flex flex-col min-w-0">
                  <div className="font-heading text-[16px] leading-[22px] font-[600] truncate">
                    {currentIntegration?.name}
                  </div>
                  <div className="text-[13px] text-textItemBlur tabular-nums">
                    {dayjs().subtract(keys, 'day').format('MMM D')} -{' '}
                    {dayjs().format('MMM D, YYYY')}
                  </div>
                </div>
              </div>
              <div
                role="radiogroup"
                aria-label={t('date_range', 'Date range')}
                className="inline-flex p-[3px] gap-[2px] rounded-[10px] bg-newBgLineColor shrink-0"
              >
                {options.map((option) => (
                  <button
                    type="button"
                    role="radio"
                    aria-checked={keys === option.key}
                    key={option.key}
                    onClick={() => selectDays(option.key)}
                    className={clsx(
                      'h-[30px] px-[12px] min-w-[72px] rounded-[8px] text-[13px] font-[500] transition-colors mobile:flex-1 mobile:min-w-0',
                      keys === option.key
                        ? 'bg-newBgColorInner dark:bg-btnSimple text-newTextColor shadow-[0_1px_2px_rgba(16,24,40,0.08)]'
                        : 'text-textItemBlur hover:text-newTextColor'
                    )}
                  >
                    {option.value}
                  </button>
                ))}
              </div>
            </div>
            <div className="-mt-[8px]">{reportLink}</div>
            <div className="flex-1">
              {!!keys && !!currentIntegration && !refresh && (
                <RenderAnalytics integration={currentIntegration} date={keys} />
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
};
