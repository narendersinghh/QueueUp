'use client';

import React, { FC, useCallback, useState } from 'react';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { Button } from '@gitroom/react/form/button';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import { fromUtc } from '@gitroom/frontend/components/layout/set.timezone';
import { useIntegrationList } from '@gitroom/frontend/components/launches/helpers/use.integration.list';
import { AddEditModal } from '@gitroom/frontend/components/new-launch/add.edit.modal.client';
import { LibraryMedia } from '@gitroom/frontend/components/media/use.media';

// Opens the post editor on the next free slot, with these files in it
const MediaPost: FC<{
  media: LibraryMedia[];
  className?: string;
  onOpen?: () => void;
}> = ({ media, className, onOpen }) => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const modals = useModals();
  const { data: integrations, isLoading, error } = useIntegrationList();
  const [opening, setOpening] = useState(false);

  const open = useCallback(async () => {
    if (error && !integrations?.length) {
      toaster.show(
        t('could_not_load_try_again', 'Could not load, please try again'),
        'warning'
      );
      return;
    }
    if (!integrations?.length) {
      toaster.show(
        t('connect_a_channel_first', 'Connect a channel first'),
        'warning'
      );
      return;
    }
    setOpening(true);
    const slot = await fetch('/posts/find-slot')
      .then((p) => (p.ok ? p.json() : null))
      .catch((): null => null);
    setOpening(false);
    if (!slot?.date) {
      toaster.show(
        t('could_not_load_try_again', 'Could not load, please try again'),
        'warning'
      );
      return;
    }
    onOpen?.();
    modals.openModal({
      id: 'add-edit-modal',
      closeOnClickOutside: false,
      removeLayout: true,
      closeOnEscape: false,
      withCloseButton: false,
      askClose: true,
      fullScreen: true,
      classNames: {
        modal: 'w-[100%] max-w-[1400px] text-textColor',
      },
      children: (
        <AddEditModal
          allIntegrations={integrations.map((p: any) => ({ ...p }))}
          integrations={integrations}
          onlyValues={[
            {
              content: '',
              image: media.map(({ id, path, thumbnail, alt }) => ({
                id,
                path,
                ...(thumbnail ? { thumbnail } : {}),
                ...(alt ? { alt } : {}),
              })),
            },
          ]}
          reopenModal={() => {}}
          mutate={() => {}}
          date={fromUtc(slot.date)}
        />
      ),
      size: '80%',
      title: ``,
    });
  }, [integrations, error, media, fetch, modals, toaster, onOpen, t]);

  return (
    <Button
      className={className}
      disabled={isLoading || !media.length}
      loading={opening}
      onClick={open}
    >
      {t('create_new_post', 'Create Post')}
    </Button>
  );
};

export default MediaPost;
