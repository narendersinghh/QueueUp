'use client';

import React, { FC, ReactNode, useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { useClickOutside } from '@mantine/hooks';
import { capitalize } from 'lodash';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { Input } from '@gitroom/react/form/input';
import { Select } from '@gitroom/react/form/select';
import { Integrations } from '@gitroom/frontend/components/launches/calendar.context';
import { useIntegrationList } from '@gitroom/frontend/components/launches/helpers/use.integration.list';
import { clientColor } from '@gitroom/frontend/components/launches/select.customer';
import {
  ChannelAvatar,
  CreativeIcon,
} from '@gitroom/frontend/components/creatives/creatives.ui';
import {
  MediaClient,
  MediaFilters,
  NO_CLIENT,
  useMediaClients,
} from '@gitroom/frontend/components/media/use.media';

export const ClientDot: FC<{ id?: string | null }> = ({ id }) => (
  <span
    className={clsx(
      'w-[8px] h-[8px] rounded-full shrink-0',
      !id && 'border border-textItemBlur'
    )}
    style={{ backgroundColor: clientColor(id) }}
  />
);

const Chip: FC<{ children: ReactNode; onRemove: () => void }> = ({
  children,
  onRemove,
}) => {
  const t = useT();
  return (
    <span className="flex items-center gap-[6px] max-w-full h-[30px] ps-[10px] pe-[4px] rounded-full bg-boxFocused text-textItemFocused text-[13px] font-[500]">
      {children}
      <button
        type="button"
        onClick={onRemove}
        aria-label={t('remove_filter', 'Remove filter')}
        className="w-[22px] h-[22px] shrink-0 rounded-full flex items-center justify-center hover:bg-boxHover outline-none focus-visible:ring-2 focus-visible:ring-btnPrimary"
      >
        <CreativeIcon name="close" size={13} />
      </button>
    </span>
  );
};

// Search, client, channel and type of the media library, and what is active.
// In the picker, phones have the last three behind a button
export const MediaFilterBar: FC<{
  filters: MediaFilters;
  onChange: (filters: MediaFilters) => void;
  compact?: boolean;
  // the picker of an image or a video only shows that type
  fixedType?: boolean;
  children?: ReactNode;
}> = ({ filters, onChange, compact, fixedType, children }) => {
  const t = useT();
  const [open, setOpen] = useState(false);
  const { data: clients } = useMediaClients();
  const { data } = useIntegrationList();
  const integrations = (data || []) as Integrations[];
  const { customer, integration, type, search } = filters;

  // the channels of the chosen client, or of every client under its name
  const groups = useMemo(() => {
    const known = clients || [];
    return [
      ...known.map((client) => ({
        ...client,
        channels: integrations.filter((p) => p.customer?.id === client.id),
      })),
      {
        id: NO_CLIENT,
        name: t('no_client_yet', 'No client yet'),
        channels: integrations.filter(
          (p) => !known.some((client) => client.id === p.customer?.id)
        ),
      },
    ].filter(
      (group) => group.channels.length && (!customer || group.id === customer)
    );
  }, [clients, integrations, customer, t]);

  const client = clients?.find((p) => p.id === customer);
  const channel = integrations.find((p) => p.id === integration);
  const types: { value?: 'image' | 'video' | 'document'; label: string }[] = [
    { label: t('all', 'All') },
    { value: 'image', label: t('images', 'Images') },
    { value: 'video', label: t('videos', 'Videos') },
    { value: 'document', label: t('pdfs', 'PDFs') },
  ];
  const chosen = [customer, integration, !fixedType && type].filter(
    (p) => p
  ).length;
  const set = (change: MediaFilters) => onChange({ ...filters, ...change });
  const collapsed = compact && !open && 'mobile:hidden';

  return (
    <div className="flex flex-col gap-[10px]">
      <div className="flex flex-wrap items-center gap-[10px]">
        <div className="w-[240px] mobile:w-auto mobile:flex-1 mobile:min-w-[180px]">
          <Input
            name="search"
            label=""
            disableForm={true}
            removeError={true}
            className="!h-[36px]"
            aria-label={t('search_media_by_name', 'Search by file name')}
            placeholder={t('search_media_by_name', 'Search by file name')}
            icon={<CreativeIcon name="search" size={16} />}
            value={search || ''}
            onChange={(e) => set({ search: e.target.value })}
          />
        </div>
        {compact && (
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            className="hidden mobile:flex items-center h-[36px] px-[14px] rounded-[10px] border border-newBorder bg-newBgColorInner text-[13px] font-[600]"
          >
            {t('filters', 'Filters')}
            {!!chosen && ` (${chosen})`}
          </button>
        )}
        {!!clients?.length && (
          <div
            className={clsx(
              'w-[180px] mobile:w-[calc(50%-5px)] mobile:min-w-[130px] mobile:flex-1',
              collapsed
            )}
          >
            <Select
              name="customer"
              label=""
              disableForm={true}
              hideErrors={true}
              className="!h-[36px] w-full"
              aria-label={t('client', 'Client')}
              value={customer || ''}
              onChange={(e: any) =>
                set({ customer: e.target.value, integration: '' })
              }
            >
              <option value="">{t('all_clients', 'All clients')}</option>
              {clients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
              <option value={NO_CLIENT}>
                {t('no_client_yet', 'No client yet')}
              </option>
            </Select>
          </div>
        )}
        {!!integrations.length && (
          <div
            className={clsx(
              'w-[180px] mobile:w-[calc(50%-5px)] mobile:min-w-[130px] mobile:flex-1',
              collapsed
            )}
          >
            <Select
              name="integration"
              label=""
              disableForm={true}
              hideErrors={true}
              className="!h-[36px] w-full"
              aria-label={t('media_channel', 'Channel')}
              value={integration || ''}
              disabled={!groups.length}
              onChange={(e: any) => set({ integration: e.target.value })}
            >
              <option value="">{t('all_channels', 'All channels')}</option>
              {groups.map((group) => (
                <optgroup key={group.id} label={group.name}>
                  {group.channels.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({capitalize(p.identifier.split('-')[0])})
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>
          </div>
        )}
        {!fixedType && (
          <div
            role="group"
            aria-label={t('type', 'Type')}
            className={clsx(
              'flex p-[3px] rounded-[10px] bg-newBgLineColor mobile:w-full',
              collapsed
            )}
          >
            {types.map((p) => (
              <button
                key={p.label}
                type="button"
                aria-pressed={type === p.value}
                onClick={() => set({ type: p.value })}
                className={clsx(
                  'h-[30px] px-[14px] mobile:flex-1 rounded-[8px] text-[13px] font-[600] transition-colors',
                  type === p.value
                    ? 'bg-newBgColorInner dark:bg-boxFocused text-newTextColor shadow-[0_1px_2px_rgba(16,24,40,0.12)]'
                    : 'text-textItemBlur hover:text-newTextColor'
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
        )}
        {children}
      </div>
      {(!!chosen || !!search?.trim()) && (
        <div className="flex flex-wrap items-center gap-[8px]">
          {!!customer && (
            <Chip onRemove={() => set({ customer: '', integration: '' })}>
              <ClientDot id={client?.id} />
              <span className="truncate">
                {client?.name || t('no_client_yet', 'No client yet')}
              </span>
            </Chip>
          )}
          {!!channel && (
            <Chip onRemove={() => set({ integration: '' })}>
              <ChannelAvatar channel={channel} size={20} />
              <span className="truncate ps-[4px]">{channel.name}</span>
            </Chip>
          )}
          {!fixedType && !!type && (
            <Chip onRemove={() => set({ type: undefined })}>
              {types.find((p) => p.value === type)?.label}
            </Chip>
          )}
          {!!search?.trim() && (
            <Chip onRemove={() => set({ search: '' })}>
              <span className="truncate">“{search.trim()}”</span>
            </Chip>
          )}
          <button
            type="button"
            onClick={() => onChange(fixedType ? { type } : {})}
            className="h-[30px] px-[8px] text-[13px] font-[600] text-textItemFocused hover:underline"
          >
            {t('clear_filters', 'Clear filters')}
          </button>
        </div>
      )}
    </div>
  );
};

// opens above its button, for the bar at the bottom
export const MoveToClient: FC<{
  clients: MediaClient[];
  disabled?: boolean;
  onMove: (client: string | null) => void;
}> = ({ clients, disabled, onMove }) => {
  const t = useT();
  const [open, setOpen] = useState(false);
  const ref = useClickOutside(() => setOpen(false));

  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [open]);

  const options: { id: string | null; name: string }[] = [
    ...clients,
    { id: null, name: t('no_client', 'No client') },
  ];

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(!open)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="h-[36px] px-[14px] rounded-[10px] border border-newBorder bg-btnSimple text-[13px] font-[600] whitespace-nowrap hover:bg-boxHover disabled:opacity-50 disabled:pointer-events-none"
      >
        {t('move_to_client', 'Move to client')}
      </button>
      {open && (
        <div
          role="menu"
          className="absolute bottom-[42px] end-0 mobile:end-auto mobile:start-0 w-[240px] max-h-[300px] overflow-y-auto scrollbar scrollbar-thumb-newSep scrollbar-track-transparent p-[6px] flex flex-col rounded-[14px] bg-newBgColorInner border border-newBorder shadow-menu"
        >
          {options.map((option) => (
            <button
              key={option.id || NO_CLIENT}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onMove(option.id);
              }}
              className="min-h-[36px] shrink-0 flex items-center gap-[10px] px-[10px] rounded-[10px] text-start text-[13px] font-[500] hover:bg-boxHover"
            >
              <ClientDot id={option.id} />
              <span className="truncate">{option.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
