'use client';

import React, { FC, useCallback, useState } from 'react';
import { escape } from 'lodash';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { Button } from '@gitroom/react/form/button';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import {
  fromUtc,
  newDayjs,
} from '@gitroom/frontend/components/layout/set.timezone';
import { useIntegrationList } from '@gitroom/frontend/components/launches/helpers/use.integration.list';
import { AddEditModal } from '@gitroom/frontend/components/new-launch/add.edit.modal.client';
import {
  CreativeDetail,
  useCreativeAction,
} from '@gitroom/frontend/components/creatives/use.creatives';

// Opens the post editor with the approved caption, media and channels. The
// creative is scheduled once the post is saved
export const ScheduleCreative: FC<{ creative: CreativeDetail }> = ({
  creative,
}) => {
  const t = useT();
  const fetch = useFetch();
  const modal = useModals();
  const toaster = useToaster();
  const save = useCreativeAction();
  const { data: integrations, isLoading } = useIntegrationList();
  const [opening, setOpening] = useState<'schedule' | 'now' | ''>('');
  // the post is made, it can't be scheduled a second time meanwhile
  const [saving, setSaving] = useState(false);

  const onSaved = useCallback(
    async (postId: string, type: string) => {
      if (type === 'draft') {
        toaster.show(
          t(
            'creative_saved_as_draft',
            'Saved as a draft. It stays in Approved until it is scheduled'
          )
        );
        return;
      }
      setSaving(true);
      await save('POST', `/${creative.id}/scheduled`, { postId });
      setSaving(false);
    },
    [creative.id, save, toaster, t]
  );

  const openEditor = useCallback(
    (when: 'schedule' | 'now') => async () => {
      // without a connected channel of the client, its filter would be empty
      const customer = integrations?.some(
        (p: any) => p.customer?.id === creative.client?.id && !p.disabled
      )
        ? creative.client?.id
        : undefined;
      const channels = creative.channels.filter((channel) =>
        integrations?.some(
          (p: any) =>
            p.id === channel.id &&
            !p.disabled &&
            // one that went to another client would be selected unseen
            (!customer || p.customer?.id === customer)
        )
      );
      if (integrations?.length && creative.client && !customer) {
        toaster.show(
          t(
            'creative_client_no_channels',
            '{{client}} has no connected channel, so the channels of all clients are shown',
            {
              client: creative.client.name,
              interpolation: { escapeValue: false },
            }
          ),
          'warning'
        );
      } else if (channels.length < creative.channels.length) {
        toaster.show(
          t(
            'creative_channel_not_connected',
            'Some of its channels are not connected anymore'
          ),
          'warning'
        );
      }
      if (!integrations?.length) {
        return;
      }
      setOpening(when);
      const slot = async () => {
        const response = await fetch(
          channels.length
            ? `/posts/find-slot/${channels[0].id}`
            : '/posts/find-slot'
        );
        return fromUtc((await response.json()).date);
      };
      const date =
        when === 'now'
          ? newDayjs()
          : // the day it was planned for, when that is still to come
          creative.publishDate &&
            fromUtc(creative.publishDate).isAfter(newDayjs())
          ? fromUtc(creative.publishDate)
          : // the editor opens without a free slot too, the date can be changed
            await slot().catch(() => newDayjs().add(1, 'hour'));
      setOpening('');

      modal.openModal({
        id: 'add-edit-modal',
        closeOnClickOutside: false,
        removeLayout: true,
        closeOnEscape: false,
        withCloseButton: false,
        fullScreen: true,
        classNames: {
          modal: 'w-[100%] max-w-[1400px] text-textColor',
        },
        children: (
          <AddEditModal
            allIntegrations={integrations.map((p: any) => ({ ...p }))}
            integrations={integrations}
            selectedChannels={channels.map((p) => p.id)}
            customer={customer}
            onlyValues={[
              {
                content: (creative.content || '')
                  .split('\n')
                  .map((line) => `<p>${escape(line)}</p>`)
                  .join(''),
                image: creative.media.map(({ id, path, thumbnail, alt }) => ({
                  id,
                  path,
                  ...(thumbnail ? { thumbnail } : {}),
                  ...(alt ? { alt } : {}),
                })),
              },
            ]}
            reopenModal={openEditor(when)}
            mutate={() => {}}
            onSaved={onSaved}
            date={date}
          />
        ),
        size: '80%',
        title: ``,
      });
    },
    [creative, integrations, fetch, modal, toaster, onSaved, t]
  );

  return (
    <>
      <Button
        secondary={true}
        disabled={isLoading || saving}
        loading={opening === 'now'}
        onClick={openEditor('now')}
      >
        {t('post_now', 'Post now')}
      </Button>
      <Button
        disabled={isLoading || saving}
        loading={saving || opening === 'schedule'}
        onClick={openEditor('schedule')}
      >
        {t('schedule', 'Schedule')}
      </Button>
    </>
  );
};
