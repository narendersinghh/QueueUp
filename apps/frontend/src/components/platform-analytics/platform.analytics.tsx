'use client';

import useSWR from 'swr';
import { FC, useCallback, useMemo, useState } from 'react';
import { groupBy, orderBy, uniqBy } from 'lodash';
import clsx from 'clsx';
import ImageWithFallback from '@gitroom/react/helpers/image.with.fallback';
import {
  isBrandMark,
  PlatformIcon,
} from '@gitroom/frontend/components/ui/platform.icon.component';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { RenderAnalytics } from '@gitroom/frontend/components/platform-analytics/render.analytics';
import dayjs from 'dayjs';
import { Button } from '@gitroom/react/form/button';
import { useRouter } from 'next/navigation';
import { useIntegrationList } from '@gitroom/frontend/components/launches/helpers/use.integration.list';
import { LoadFailed } from '@gitroom/frontend/components/logs/logs.ui';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import useCookie from 'react-use-cookie';
import {
  clientColor,
  clientInitials,
  clientWash,
} from '@gitroom/frontend/components/launches/select.customer';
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

// A channel of the list
const ChannelRow: FC<{
  integration: any;
  active: boolean;
  onSelect: (integration: any) => void;
}> = ({ integration, active, onSelect }) => (
  <button
    type="button"
    aria-pressed={active}
    title={integration.name}
    onClick={() => onSelect(integration)}
    className={clsx(
      'relative flex gap-[10px] items-center h-[40px] px-[8px] rounded-[10px] text-[14px] text-start group/profile transition-colors shrink-0 group-[.sidebar]:justify-center mobile:h-[36px] mobile:pe-[12px] mobile:rounded-full mobile:border',
      active
        ? 'bg-boxFocused text-textItemFocused font-[600] mobile:border-transparent'
        : 'hover:bg-boxHover mobile:border-newBorder'
    )}
  >
    {active && (
      <span className="absolute start-[-8px] top-[10px] bottom-[10px] w-[3px] rounded-e-[3px] bg-brand-yellow group-[.sidebar]:start-[-8px] mobile:hidden" />
    )}
    {/* a brand mark can't be dimmed with its row (see isBrandMark) */}
    <div
      className={clsx(
        // isolated: the reconnect mark stays under the popups
        'relative isolate flex justify-center items-center shrink-0',
        !isBrandMark(integration.identifier) &&
          integration.disabled &&
          'opacity-50'
      )}
    >
      {(integration.inBetweenSteps || integration.refreshNeeded) && (
        <div className="absolute start-0 top-0 w-[28px] h-[28px]">
          <div className="bg-red-500 text-white w-[13px] h-[13px] rounded-full -start-[5px] -top-[4px] absolute z-[200] text-[9px] flex justify-center items-center">
            !
          </div>
          <div className="bg-primary/60 w-[28px] h-[28px] start-0 top-0 absolute rounded-full z-[199]" />
        </div>
      )}
      <ImageWithFallback
        fallbackSrc="/no-picture.jpg"
        src={integration.picture || '/no-picture.jpg'}
        className={clsx(
          'rounded-full min-w-[28px] min-h-[28px]',
          isBrandMark(integration.identifier) &&
            integration.disabled &&
            'opacity-50'
        )}
        alt={integration.identifier}
        width={28}
        height={28}
      />
      {/* a brand mark stays above the reconnect overlay (z-[199]),
                      the wrapper is isolated so it stays under the tooltips */}
      <PlatformIcon
        identifier={integration.identifier}
        size={14}
        inactive={integration.disabled}
        className="absolute -bottom-[3px] -end-[4px]"
        iconClassName="z-10 rounded-full border-[1.5px] border-newBgColorInner"
        markClassName="z-[201] -mb-[5px] -me-[3px] bg-newBgColorInner"
      />
    </div>
    <div
      className={clsx(
        'flex-1 min-w-0 truncate group-[.sidebar]:hidden mobile:flex-none mobile:max-w-[160px]',
        integration.disabled && 'opacity-50'
      )}
    >
      {integration.name}
    </div>
  </button>
);

// The channels of a client, in a box of the client's colour like in the
// calendar. On phones the channels are one row, the client is a label in it.
const ClientFolder: FC<{
  client: { id: string; name: string; channels: any[] };
  header: boolean;
  collapsed: boolean;
  current?: string;
  onSelect: (integration: any) => void;
}> = ({ client, header, collapsed, current, onSelect }) => {
  const t = useT();
  const storage = `analytics_${client.id || 'none'}_isOpen`;
  const [isOpen, setIsOpen] = useState(
    () => localStorage.getItem(storage) !== '0'
  );
  const toggle = useCallback(() => {
    localStorage.setItem(storage, isOpen ? '0' : '1');
    setIsOpen(!isOpen);
  }, [isOpen, storage]);
  const color = clientColor(client.id);
  const label = client.name || t('no_client', 'No client');
  const wash = (amount: number) =>
    color && !collapsed
      ? { backgroundImage: clientWash(color, amount) }
      : undefined;

  return (
    <div
      className={clsx(
        'flex flex-col shrink-0 rounded-[12px] mobile:flex-row mobile:items-center mobile:gap-[6px] mobile:p-[4px]',
        header && !collapsed && 'border border-newBorder p-[6px]',
        header && 'mb-[6px] mobile:mb-0'
      )}
      style={header ? wash(9) : undefined}
    >
      {header && (
        <button
          type="button"
          aria-expanded={isOpen}
          title={`${label} (${client.channels.length})`}
          onClick={toggle}
          className={clsx(
            'flex items-center gap-[8px] h-[32px] px-[6px] rounded-[8px] text-start hover:bg-boxHover transition-colors mobile:shrink-0',
            collapsed && 'justify-center'
          )}
          style={wash(16)}
        >
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className={clsx(
              'shrink-0 text-textItemBlur transition-transform group-[.sidebar]:hidden',
              !isOpen && '-rotate-90'
            )}
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
          <span
            className={clsx(
              'w-[20px] h-[20px] shrink-0 rounded-[6px] flex items-center justify-center text-[9px] font-[700]',
              client.id
                ? 'text-white'
                : 'border border-dashed border-textItemBlur text-textItemBlur'
            )}
            style={{ backgroundColor: color }}
          >
            {client.id ? clientInitials(client.name) : '?'}
          </span>
          <span
            className={clsx(
              'flex-1 min-w-0 truncate text-[13px] group-[.sidebar]:hidden mobile:flex-none mobile:max-w-[140px]',
              client.id ? 'font-[600]' : 'font-[500] text-textItemBlur'
            )}
          >
            {label}
          </span>
          <span className="text-[11px] font-[500] tabular-nums text-textItemBlur group-[.sidebar]:hidden">
            {client.channels.length}
          </span>
        </button>
      )}
      {isOpen && (
        <div
          className={clsx(
            'flex flex-col gap-[2px] mobile:flex-row mobile:gap-[6px]',
            header && 'pt-[4px] mobile:pt-0'
          )}
        >
          {client.channels.map((integration) => (
            <ChannelRow
              key={integration.id}
              integration={integration}
              active={current === integration.id}
              onSelect={onSelect}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const PlatformAnalytics = () => {
  const t = useT();
  const router = useRouter();

  const [current, setCurrent] = useState<string>();
  const [key, setKey] = useState(7);
  const [refresh, setRefresh] = useState(false);
  const [collapseMenu, setCollapseMenu] = useCookie('collapseMenu', '0');
  const { data: channels, isLoading, error, mutate } = useIntegrationList();
  const sortedIntegrations = useMemo(() => {
    return orderBy(
      (channels || []).filter((f: any) => f.analyticsDays?.length),
      ['type', 'disabled', 'identifier'],
      ['desc', 'asc', 'asc']
    );
  }, [channels]);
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
                  'you_have_to_add_social_media_channels',
                  'You have to add Social Media channels'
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
        </div>
      </div>
    );
  }
  return (
    <>
      <div
        className={clsx(
          'mix-dark text-newTextColor bg-newBgColorInner flex flex-col shrink-0 transition-[width] duration-200 mobile:w-full',
          collapseMenu === '1' ? 'group sidebar w-[72px]' : 'w-[260px]'
        )}
      >
        <div className="flex items-center gap-[8px] h-[56px] px-[16px] group-[.sidebar]:px-0 group-[.sidebar]:justify-center mobile:hidden">
          <h2 className="group-[.sidebar]:hidden flex-1 font-heading text-[16px] font-[600]">
            {t('channels')}
          </h2>
          <span className="group-[.sidebar]:hidden min-w-[22px] h-[20px] px-[6px] rounded-full bg-newBgLineColor text-[12px] font-[600] text-textItemBlur flex items-center justify-center tabular-nums">
            {sortedIntegrations.length}
          </span>
          <button
            type="button"
            aria-label={
              collapseMenu === '1'
                ? t('expand', 'Expand')
                : t('collapse', 'Collapse')
            }
            onClick={() => setCollapseMenu(collapseMenu === '1' ? '0' : '1')}
            className="group-[.sidebar]:rotate-[180deg] w-[32px] h-[32px] rounded-[8px] flex items-center justify-center text-textItemBlur hover:text-newTextColor hover:bg-boxHover transition-colors"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
        </div>
        <div className="flex flex-col gap-[2px] px-[8px] pb-[16px] overflow-y-auto mobile:flex-row mobile:gap-[6px] mobile:overflow-x-auto mobile:p-[12px] scrollbar scrollbar-thumb-newColColor scrollbar-track-transparent">
          {clients.map((client) => (
            <ClientFolder
              key={client.id}
              client={client}
              // without any client there is nothing to tell apart
              header={clients.length > 1 || !!client.id}
              collapsed={collapseMenu === '1'}
              current={currentIntegration?.id}
              onSelect={select}
            />
          ))}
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
                    onClick={() => setKey(option.key)}
                    className={clsx(
                      'h-[30px] px-[12px] min-w-[72px] rounded-[8px] text-[13px] font-[500] transition-colors mobile:flex-1 mobile:min-w-0',
                      keys === option.key
                        ? 'bg-newBgColorInner text-newTextColor shadow-[0_1px_2px_rgba(16,24,40,0.08)]'
                        : 'text-textItemBlur hover:text-newTextColor'
                    )}
                  >
                    {option.value}
                  </button>
                ))}
              </div>
            </div>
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
