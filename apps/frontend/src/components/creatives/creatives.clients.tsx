'use client';

import React, { FC } from 'react';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { Button } from '@gitroom/react/form/button';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { clientColor } from '@gitroom/frontend/components/launches/select.customer';
import { smallButton } from '@gitroom/frontend/components/settings/settings.ui';
import {
  CreativeChannel,
  useCreativeClients,
} from '@gitroom/frontend/components/creatives/use.creatives';
import {
  ChannelAvatar,
  CreativeEmpty,
} from '@gitroom/frontend/components/creatives/creatives.ui';
import { useClientLink } from '@gitroom/frontend/components/creatives/client.link';
import { useCreativeForms } from '@gitroom/frontend/components/creatives/creative.form';

const Channels: FC<{ channels: CreativeChannel[] }> = ({ channels }) => (
  <div className="flex flex-wrap gap-x-[18px] gap-y-[12px]">
    {channels.map((channel) => (
      <div
        key={channel.id}
        className="flex items-center gap-[12px] text-[13px] text-newTextColor min-w-0"
      >
        <ChannelAvatar channel={channel} />
        <span className="truncate">{channel.name}</span>
      </div>
    ))}
  </div>
);

// a website typed without https:// is still a link
const websiteUrl = (website: string) =>
  /^https?:\/\//i.test(website) ? website : `https://${website}`;

// The clients someone works for, with their networks and brand
export const CreativesClients: FC<{
  onShow: (client: string) => void;
  onCreated: (id: string) => void;
}> = ({ onShow, onCreated }) => {
  const t = useT();
  const user = useUser();
  const forms = useCreativeForms();
  const openLink = useClientLink();
  const { data } = useCreativeClients();
  const manager = !user?.creativeOnly;

  if (!data) {
    return (
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,380px),1fr))] gap-[16px]">
        {[0, 1, 2].map((p) => (
          <div
            key={p}
            className="h-[240px] rounded-[14px] bg-newBgLineColor animate-pulse"
          />
        ))}
      </div>
    );
  }

  if (!data.clients?.length && !data.unassigned?.length) {
    return (
      <CreativeEmpty
        icon="people"
        title={t('no_clients_yet', 'No clients yet')}
        description={
          manager
            ? t(
                'no_clients_yet_hint',
                'Connect a channel in the calendar and give it a client. The client then shows up here.'
              )
            : t(
                'no_clients_yet_creative_hint',
                'Ask your manager to give you access to a client.'
              )
        }
      />
    );
  }

  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,380px),1fr))] gap-[16px]">
      {(data.clients || []).map((client) => (
        <section
          key={client.id}
          className="rounded-[14px] border border-newBorder bg-newBgColorInner p-[18px] flex flex-col gap-[16px]"
        >
          <div className="flex items-start gap-[10px]">
            <span
              className="w-[10px] h-[10px] mt-[7px] rounded-full shrink-0"
              style={{ backgroundColor: clientColor(client.id) }}
            />
            <div className="flex-1 min-w-0">
              <h3 className="font-heading text-[16px] leading-[24px] font-[600] text-newTextColor [overflow-wrap:anywhere]">
                {client.name}
              </h3>
              {!!client.website && (
                <a
                  href={websiteUrl(client.website)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block text-[13px] text-newTableTextFocused hover:underline truncate"
                >
                  {client.website.replace(/^https?:\/\//i, '')}
                </a>
              )}
            </div>
            {manager && (
              <Button
                secondary={true}
                className={smallButton}
                onClick={() => forms.editClient(client)}
              >
                {t('edit', 'Edit')}
              </Button>
            )}
          </div>
          {client.channels.length ? (
            <Channels channels={client.channels} />
          ) : (
            <div className="text-[13px] text-textItemBlur">
              {t(
                'client_has_no_channels',
                'This client has no connected channels yet.'
              )}
            </div>
          )}
          {!!client.about && (
            <div className="text-[14px] leading-[21px] text-newTextColor whitespace-pre-wrap [overflow-wrap:anywhere]">
              {client.about}
            </div>
          )}
          {client.brandNotes ? (
            <div className="rounded-[10px] bg-newTableHeader border border-newTableBorder px-[14px] py-[12px]">
              <div className="text-[12px] font-[600] text-textItemBlur pb-[4px]">
                {t('brand_notes', 'Brand notes')}
              </div>
              <div className="text-[14px] leading-[21px] text-newTextColor whitespace-pre-wrap [overflow-wrap:anywhere]">
                {client.brandNotes}
              </div>
            </div>
          ) : (
            manager && (
              <button
                type="button"
                onClick={() => forms.editClient(client)}
                className="rounded-[10px] border border-dashed border-newSep px-[14px] py-[12px] text-start text-[13px] leading-[19px] text-textItemBlur hover:bg-boxHover"
              >
                <span className="font-[600] text-newTableTextFocused">
                  {t('add_brand_notes', 'Add brand notes')}
                </span>
                <br />
                {t(
                  'brand_notes_empty',
                  'Colours, fonts and tone of this client help designers get it right the first time.'
                )}
              </button>
            )
          )}
          <div className="mt-auto flex flex-wrap items-center justify-between gap-[8px]">
            <button
              type="button"
              onClick={() => onShow(client.id)}
              className="text-[13px] font-[600] text-newTableTextFocused hover:underline"
            >
              {client.open
                ? `${client.open} ${t('in_progress', 'in progress')}`
                : t('see_creatives', 'See creatives')}
            </button>
            <div className="flex flex-wrap gap-[8px]">
              {manager && (
                <Button
                  secondary={true}
                  className={smallButton}
                  onClick={() => openLink(client)}
                >
                  {t('client_approval_link', 'Approval link')}
                </Button>
              )}
              <Button
                secondary={true}
                className={smallButton}
                onClick={() => forms.submitCreative(onCreated, client.id)}
              >
                {t('submit_creative', 'Submit creative')}
              </Button>
            </div>
          </div>
        </section>
      ))}
      {!!data.unassigned?.length && (
        <section className="rounded-[14px] border border-dashed border-newSep p-[18px] flex flex-col gap-[14px]">
          <div>
            <h3 className="font-heading text-[16px] leading-[24px] font-[600] text-newTextColor">
              {t('channels_without_client', 'Channels without a client')}
            </h3>
            <div className="text-[13px] leading-[19px] text-textItemBlur">
              {t(
                'channels_without_client_hint',
                'Give them a client in the calendar, so its designers can use them.'
              )}
            </div>
          </div>
          <Channels channels={data.unassigned} />
        </section>
      )}
    </div>
  );
};
