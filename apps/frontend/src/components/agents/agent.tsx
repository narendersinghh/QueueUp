'use client';

import React, {
  createContext,
  FC,
  useCallback,
  useMemo,
  useState,
  ReactNode,
} from 'react';
import clsx from 'clsx';
import useCookie from 'react-use-cookie';
import useSWR from 'swr';
import { orderBy } from 'lodash';
import ImageWithFallback from '@gitroom/react/helpers/image.with.fallback';
import {
  isBrandMark,
  PlatformIcon,
} from '@gitroom/frontend/components/ui/platform.icon.component';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useWaitForClass } from '@gitroom/helpers/utils/use.wait.for.class';
import { MultiMediaComponent } from '@gitroom/frontend/components/media/media.component';
import { Integration } from '@prisma/client';
import Link from 'next/link';
import { useParams, usePathname, useRouter } from 'next/navigation';
import { useT } from '@gitroom/react/translation/get.transation.service.client';

export const MediaPortal: FC<{
  media: { path: string; id: string }[];
  value: string;
  setMedia: (event: {
    target: {
      name: string;
      value?: {
        id: string;
        path: string;
        alt?: string;
        thumbnail?: string;
        thumbnailTimestamp?: number;
      }[];
    };
  }) => void;
}> = ({ media, setMedia, value }) => {
  const waitForClass = useWaitForClass('copilotKitMessages');
  const t = useT();
  if (!waitForClass) return null;
  return (
    <div className="w-full max-w-[800px] mx-auto px-[12px] mobile:px-[4px] whitespace-nowrap editor rm-bg">
      <MultiMediaComponent
        allData={[{ content: value }]}
        text={value}
        label={t('attachments', 'Attachments')}
        description=""
        value={media}
        dummy={false}
        name="image"
        onChange={setMedia}
        onOpen={() => {}}
        onClose={() => {}}
      />
    </div>
  );
};

export const AgentList: FC<{ onChange: (arr: any[]) => void }> = ({
  onChange,
}) => {
  const fetch = useFetch();
  const t = useT();
  const [selected, setSelected] = useState([]);

  const load = useCallback(async () => {
    return (await (await fetch('/integrations/list')).json()).integrations;
  }, []);

  const [collapseMenu, setCollapseMenu] = useCookie('collapseMenu', '0');

  const { data } = useSWR('integrations', load, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    revalidateOnMount: true,
    refreshWhenHidden: false,
    refreshWhenOffline: false,
    fallbackData: [],
  });

  const setIntegration = useCallback(
    (integration: Integration) => () => {
      if (selected.some((p) => p.id === integration.id)) {
        onChange(selected.filter((p) => p.id !== integration.id));
        setSelected(selected.filter((p) => p.id !== integration.id));
      } else {
        onChange([...selected, integration]);
        setSelected([...selected, integration]);
      }
    },
    [selected]
  );

  const sortedIntegrations = useMemo(() => {
    return orderBy(
      data || [],
      ['type', 'disabled', 'identifier'],
      ['desc', 'asc', 'asc']
    );
  }, [data]);

  return (
    <div
      className={clsx(
        'trz mix-dark text-newTextColor bg-newBgColorInner flex flex-col transition-[width] duration-200 relative shrink-0 mobile:w-full mobile:order-1',
        collapseMenu === '1' ? 'group sidebar w-[72px]' : 'w-[260px]'
      )}
    >
      <div className="absolute top-0 start-0 w-full h-full flex flex-col mobile:static mobile:h-auto overflow-auto scrollbar scrollbar-thumb-newColColor scrollbar-track-transparent">
        <div className="flex items-center gap-[8px] h-[56px] shrink-0 px-[16px] group-[.sidebar]:px-0 group-[.sidebar]:justify-center mobile:hidden">
          <div className="group-[.sidebar]:hidden flex-1 min-w-0">
            <h2 className="font-heading text-[16px] font-[600] truncate">
              {t('select_channels', 'Select Channels')}
            </h2>
          </div>
          {!!selected.length && (
            <span className="group-[.sidebar]:hidden min-w-[22px] h-[20px] px-[6px] rounded-full bg-btnPrimary text-white text-[12px] font-[600] flex items-center justify-center tabular-nums">
              {selected.length}
            </span>
          )}
          <button
            type="button"
            aria-label={t('collapse', 'Collapse')}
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
        <div className="flex flex-col gap-[2px] px-[8px] pb-[16px] mobile:flex-row mobile:gap-[6px] mobile:overflow-x-auto mobile:p-[12px]">
          {sortedIntegrations.map((integration) => {
            const active = selected.some((p) => p.id === integration.id);
            return (
              <button
                type="button"
                onClick={setIntegration(integration)}
                key={integration.id}
                aria-pressed={active}
                title={integration.name}
                className={clsx(
                  'flex gap-[10px] items-center h-[40px] px-[8px] rounded-[10px] text-[14px] text-start group/profile transition-colors shrink-0 group-[.sidebar]:justify-center mobile:h-[36px] mobile:pe-[12px] mobile:rounded-full mobile:border',
                  active
                    ? 'bg-boxFocused text-textItemFocused font-[600] mobile:border-transparent'
                    : 'hover:bg-boxHover mobile:border-newBorder'
                )}
              >
                {/* a brand mark can't be dimmed with its row (see isBrandMark) */}
                <div
                  className={clsx(
                    'relative flex justify-center items-center shrink-0',
                    isBrandMark(integration.identifier)
                      ? 'isolate'
                      : integration.disabled && 'opacity-50'
                  )}
                >
                  {(integration.inBetweenSteps ||
                    integration.refreshNeeded) && (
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
                  {/* a brand mark stays above the reconnect overlay (z-[199]) */}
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
                <span
                  className={clsx(
                    'w-[18px] h-[18px] rounded-[6px] border flex items-center justify-center shrink-0 transition-colors group-[.sidebar]:hidden mobile:hidden',
                    active
                      ? 'bg-btnPrimary border-btnPrimary text-white'
                      : 'border-newSep text-transparent'
                  )}
                >
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M5 12l5 5L20 7" />
                  </svg>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const PropertiesContext = createContext({ properties: [] });
export const Agent: FC<{ children: ReactNode }> = ({ children }) => {
  const [properties, setProperties] = useState([]);

  return (
    <PropertiesContext.Provider value={{ properties }}>
      <AgentList onChange={setProperties} />
      <div className="bg-newBgColor flex flex-1 min-w-0 mobile:order-3 mobile:min-h-[500px]">
        {children}
      </div>
      <Threads />
    </PropertiesContext.Provider>
  );
};

const Threads: FC = () => {
  const fetch = useFetch();
  const router = useRouter();
  const pathname = usePathname();
  const t = useT();
  const threads = useCallback(async () => {
    return (await fetch('/copilot/list')).json();
  }, []);
  const { id } = useParams<{ id: string }>();

  const { data } = useSWR('threads', threads);

  return (
    <div className="trz bg-newBgColorInner flex flex-col relative shrink-0 w-[260px] mobile:w-full mobile:order-2">
      <div className="absolute top-0 start-0 w-full h-full flex flex-col gap-[16px] p-[16px] mobile:p-[12px] mobile:static mobile:h-auto mobile:flex-row mobile:gap-[8px] mobile:items-center overflow-auto scrollbar scrollbar-thumb-newColColor scrollbar-track-transparent">
        <Link
          href={`/agents`}
          className="shrink-0 h-[40px] px-[14px] rounded-[10px] bg-btnPrimary text-white text-[14px] font-[600] flex items-center gap-[8px] whitespace-nowrap outline-none hover:brightness-[1.15] transition-[filter]"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="shrink-0"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
          <span className="flex-1 text-start">
            {t('start_a_new_chat', 'Start a new chat')}
          </span>
        </Link>
        {!!data?.threads?.length && (
          <div className="flex flex-col gap-[4px] min-w-0 mobile:flex-row mobile:gap-[6px]">
            <div className="px-[10px] pb-[4px] text-[12px] font-[500] uppercase tracking-[0.04em] text-textItemBlur mobile:hidden">
              {t('recent_chats', 'Recent chats')}
            </div>
            {data.threads.map((p: any) => (
              <Link
                className={clsx(
                  'flex items-center gap-[8px] h-[36px] px-[10px] rounded-[8px] text-[14px] cursor-pointer transition-colors mobile:shrink-0 mobile:max-w-[200px] mobile:rounded-full mobile:border mobile:border-newBorder',
                  p.id === id
                    ? 'bg-boxFocused text-textItemFocused font-[500] mobile:border-transparent'
                    : 'text-newTextColor hover:bg-boxHover'
                )}
                href={`/agents/${p.id}`}
                key={p.id}
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="shrink-0 opacity-60"
                >
                  <path d="M21 12a8 8 0 0 1-11.6 7.1L4 21l1.9-5.4A8 8 0 1 1 21 12Z" />
                </svg>
                <span className="truncate">{p.title}</span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
