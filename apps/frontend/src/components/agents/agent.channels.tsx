'use client';

import React, { FC, useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import Link from 'next/link';
import { groupBy, orderBy } from 'lodash';
import ImageWithFallback from '@gitroom/react/helpers/image.with.fallback';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import {
  isBrandMark,
  PlatformIcon,
} from '@gitroom/frontend/components/ui/platform.icon.component';
import {
  clientColor,
  clientInitials,
} from '@gitroom/frontend/components/launches/select.customer';
import { Integrations } from '@gitroom/frontend/components/launches/calendar.context';
import {
  isUsable,
  useAgentContext,
} from '@gitroom/frontend/components/agents/agent';

export const ChannelPicture: FC<{
  picture?: string | null;
  identifier?: string;
  size?: number;
  disabled?: boolean;
}> = ({ picture, identifier, size = 28, disabled }) => (
  <span
    className={clsx(
      'relative flex h-fit shrink-0',
      disabled && !isBrandMark(identifier) && 'opacity-50'
    )}
  >
    <ImageWithFallback
      fallbackSrc="/no-picture.jpg"
      src={picture || '/no-picture.jpg'}
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className="rounded-full object-cover"
    />
    <PlatformIcon
      identifier={identifier}
      size={Math.round(size / 2)}
      inactive={disabled}
      className="absolute -bottom-[2px] -end-[3px]"
      iconClassName="rounded-full border-[1.5px] border-newBgColorInner"
      markClassName="bg-newBgColorInner"
    />
  </span>
);

export const CheckBox: FC<{ checked: boolean; some?: boolean }> = ({
  checked,
  some,
}) => (
  <span
    className={clsx(
      'w-[18px] h-[18px] rounded-[6px] border flex items-center justify-center shrink-0 transition-colors',
      checked || some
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
      aria-hidden="true"
    >
      <path d={some && !checked ? 'M6 12h12' : 'M5 12l5 5L20 7'} />
    </svg>
  </span>
);

// The channels the chat may post to, by client
export const ChannelsPopover: FC<{ onClose: () => void }> = ({ onClose }) => {
  const t = useT();
  const { integrations, properties, setChannels } = useAgentContext();
  const [search, setSearch] = useState('');

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onClose]);

  const groups = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = integrations.filter(
      (p) =>
        !query ||
        p.name?.toLowerCase().includes(query) ||
        p.identifier?.toLowerCase().includes(query) ||
        p.customer?.name?.toLowerCase().includes(query)
    );
    return orderBy(
      Object.values(groupBy(list, (p) => p.customer?.id || '')).map(
        (channels) => ({
          id: channels[0].customer?.id || '',
          name: channels[0].customer?.name || '',
          channels: orderBy(channels, ['disabled', 'identifier'], ['asc', 'asc']),
        })
      ),
      // clients A-Z, channels without a client last
      [(p) => (p.id ? 0 : 1), (p) => p.name.toLowerCase()],
      ['asc', 'asc']
    );
  }, [integrations, search]);

  const isSelected = (p: Integrations) => properties.some((s) => s.id === p.id);

  return (
    <div
      role="dialog"
      aria-label={t('agent_choose_channels', 'Choose channels')}
      className="absolute z-[50] start-0 bottom-[calc(100%+8px)] w-[380px] mobile:w-full max-h-[min(440px,52dvh)] flex flex-col rounded-[14px] bg-newBgColorInner border border-newBorder shadow-menu text-newTextColor overflow-hidden"
    >
      {!integrations.length ? (
        <div className="p-[20px] flex flex-col items-start gap-[12px] text-[14px]">
          {t(
            'agent_no_channels',
            'Connect a channel first, then you can choose it here.'
          )}
          <Link
            href="/launches"
            className="h-[36px] px-[14px] rounded-[10px] bg-btnPrimary text-white text-[13px] font-[600] flex items-center"
          >
            {t('add_channel', 'Add channel')}
          </Link>
        </div>
      ) : (
        <>
          <div className="p-[10px] border-b border-newBorder">
            <input
              autoFocus
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t(
                'agent_search_channels',
                'Search channels or clients'
              )}
              aria-label={t(
                'agent_search_channels',
                'Search channels or clients'
              )}
              className="w-full h-[36px] px-[12px] rounded-[10px] bg-newBgColor border border-newBorder text-[13px] placeholder:text-textItemBlur outline-none focus:border-btnPrimary"
            />
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto p-[6px] scrollbar scrollbar-thumb-newColColor scrollbar-track-transparent">
            {groups.map((group) => {
              const usable = group.channels.filter(isUsable);
              const count = usable.filter(isSelected).length;
              const all = !!usable.length && count === usable.length;
              return (
                <div key={group.id || 'none'} className="pb-[6px]">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={all ? true : count ? 'mixed' : false}
                    disabled={!usable.length}
                    title={t('agent_select_all', 'Select all')}
                    onClick={() =>
                      setChannels(
                        usable.map((p) => p.id),
                        !all
                      )
                    }
                    className="w-full h-[36px] px-[8px] flex items-center gap-[10px] rounded-[8px] text-start hover:bg-boxHover disabled:pointer-events-none"
                  >
                    {group.id && (
                      <span
                        style={{ backgroundColor: clientColor(group.id) }}
                        className="w-[22px] h-[22px] rounded-[6px] text-white text-[10px] font-[700] flex items-center justify-center shrink-0"
                      >
                        {clientInitials(group.name)}
                      </span>
                    )}
                    <span className="flex-1 min-w-0 truncate text-[13px] font-[600]">
                      {group.name || t('agent_no_client', 'No client')}
                    </span>
                    <CheckBox checked={all} some={!!count} />
                  </button>
                  {group.channels.map((channel) => (
                    <button
                      key={channel.id}
                      type="button"
                      role="checkbox"
                      aria-checked={isSelected(channel)}
                      disabled={!isUsable(channel)}
                      onClick={() =>
                        setChannels([channel.id], !isSelected(channel))
                      }
                      className="w-full h-[40px] px-[8px] flex items-center gap-[10px] rounded-[8px] text-start hover:bg-boxHover disabled:cursor-not-allowed"
                    >
                      <ChannelPicture
                        picture={channel.picture}
                        identifier={channel.identifier}
                        size={26}
                        disabled={!isUsable(channel)}
                      />
                      <span
                        className={clsx(
                          'flex-1 min-w-0 truncate text-[14px]',
                          !isUsable(channel) && 'opacity-50'
                        )}
                      >
                        {channel.name}
                      </span>
                      {isUsable(channel) && channel.refreshNeeded && (
                        <span className="text-[12px] font-[500] text-red-600 dark:text-red-400">
                          {t('login_ended', 'Login ended')}
                        </span>
                      )}
                      {isUsable(channel) ? (
                        <CheckBox checked={isSelected(channel)} />
                      ) : (
                        <span className="text-[12px] text-textItemBlur">
                          {t('disabled', 'Disabled')}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              );
            })}
            {!groups.length && (
              <div className="p-[12px] text-[13px] text-textItemBlur">
                {t('agent_no_channels_found', 'No channels found')}
              </div>
            )}
          </div>
          <div className="flex items-center gap-[8px] p-[10px] border-t border-newBorder">
            <span className="flex-1 text-[13px] text-textItemBlur tabular-nums">
              {t('agent_channels_selected', '{{count}} selected', {
                count: properties.length,
              })}
            </span>
            {!!properties.length && (
              <button
                type="button"
                onClick={() =>
                  setChannels(
                    integrations.map((p) => p.id),
                    false
                  )
                }
                className="h-[34px] px-[12px] rounded-[8px] text-[13px] font-[500] hover:bg-boxHover"
              >
                {t('clear', 'Clear')}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="h-[34px] px-[14px] rounded-[8px] bg-btnPrimary text-white text-[13px] font-[600] hover:brightness-[1.15]"
            >
              {t('done', 'Done')}
            </button>
          </div>
        </>
      )}
    </div>
  );
};
