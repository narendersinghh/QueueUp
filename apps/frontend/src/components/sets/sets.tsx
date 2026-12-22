'use client';
import 'reflect-metadata';

import React, { FC, useCallback, useMemo, useState } from 'react';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import useSWR from 'swr';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { Button } from '@gitroom/react/form/button';
import { Input } from '@gitroom/react/form/input';
import { useToaster } from '@gitroom/react/toaster/toaster';
import clsx from 'clsx';
import { deleteDialog } from '@gitroom/react/helpers/delete.dialog';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import {
  SettingsEmpty,
  SettingsHeader,
  SettingsIcon,
  SettingsItem,
  SettingsSection,
  dangerButton,
  smallButton,
} from '@gitroom/frontend/components/settings/settings.ui';
import { AddEditModal } from '@gitroom/frontend/components/new-launch/add.edit.modal.client';
import { newDayjs } from '@gitroom/frontend/components/layout/set.timezone';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';

const SaveSetModal: FC<{
  postData: any;
  initialValue?: string;
  onSave: (name: string) => void;
  onCancel: () => void;
}> = ({ postData, onSave, onCancel, initialValue }) => {
  const [name, setName] = useState(initialValue);
  const t = useT();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim()) {
      onSave(name.trim());
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div>
        <Input
          label="Template name"
          translationKey="label_set_name"
          name="setName"
          value={name}
          disableForm={true}
          onChange={(e) => setName(e.target.value)}
          placeholder="Enter a name for this set"
          autoFocus
        />
      </div>
      <div className="flex gap-2 justify-end">
        <Button type="button" secondary onClick={onCancel}>
          {t('cancel', 'Cancel')}
        </Button>
        <Button type="submit" disabled={!name.trim()}>
          {t('save', 'Save')}
        </Button>
      </div>
    </form>
  );
};

export const Sets: FC = () => {
  const fetch = useFetch();
  const user = useUser();
  const modal = useModals();
  const toaster = useToaster();

  const load = useCallback(async (path: string) => {
    return (await (await fetch(path)).json()).integrations;
  }, []);

  const { isLoading, data: integrations } = useSWR('/integrations/list', load, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    revalidateOnMount: true,
    refreshWhenHidden: false,
    refreshWhenOffline: false,
    fallbackData: [],
  });

  const list = useCallback(async () => {
    return (await fetch('/sets')).json();
  }, []);

  const { data, mutate } = useSWR('sets', list, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    revalidateOnMount: true,
    refreshWhenHidden: false,
    refreshWhenOffline: false,
  });

  const addSet = useCallback(
    (params?: { id?: string; name?: string; content?: string }) => () => {
      modal.openModal({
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
            allIntegrations={integrations.map((p: any) => ({
              ...p,
            }))}
            {...(params?.id ? { set: JSON.parse(params.content) } : {})}
            addEditSets={(data) => {
              modal.openModal({
                title: 'Save as template',
                children: (
                  <SaveSetModal
                    initialValue={params?.name || ''}
                    postData={data}
                    onSave={async (name: string) => {
                      try {
                        await fetch('/sets', {
                          method: 'POST',
                          body: JSON.stringify({
                            ...(params?.id ? { id: params.id } : {}),
                            name,
                            content: JSON.stringify(data),
                          }),
                        });
                        modal.closeAll();
                        mutate();
                        toaster.show('Template saved', 'success');
                      } catch (error) {
                        toaster.show('Could not save the template', 'warning');
                      }
                    }}
                    onCancel={() => modal.closeAll()}
                  />
                ),
              });
            }}
            reopenModal={() => {}}
            mutate={() => {}}
            integrations={integrations}
            date={newDayjs()}
          />
        ),
        title: ``,
      });
    },
    [integrations]
  );

  const deleteSet = useCallback(
    (data: any) => async () => {
      if (await deleteDialog(`Are you sure you want to delete ${data.name}?`)) {
        await fetch(`/sets/${data.id}`, {
          method: 'DELETE',
        });
        mutate();
        toaster.show('Template deleted', 'success');
      }
    },
    []
  );

  const t = useT();

  const addButton = (
    <Button className={smallButton} onClick={addSet()}>
      <span className="flex items-center gap-[6px]">
        <SettingsIcon name="plus" size={16} />
        {t('add_a_set', 'Add a template')}
      </span>
    </Button>
  );

  return (
    <div className="flex flex-col gap-[16px]">
      <SettingsHeader
        title={t('sets', 'Post templates')}
        description={t(
          'sets_description',
          'Manage your content sets for easy reuse across posts.'
        )}
      />
      <SettingsSection
        title={t('your_sets', 'Your sets')}
        description={t('sets_count', '{{count}} saved', {
          count: data?.length || 0,
        })}
        action={!!data?.length && addButton}
      >
        {!data?.length ? (
          <SettingsEmpty
            icon={<SettingsIcon name="sets" />}
            title={t('no_sets_yet', 'No sets yet')}
            description={t(
              'no_sets_description',
              'Save channels, settings and content as a template, then start new posts from it.'
            )}
            action={addButton}
          />
        ) : (
          data.map((p: any) => (
            <SettingsItem
              key={p.id}
              title={p.name}
              actions={
                <>
                  <Button
                    secondary={true}
                    className={smallButton}
                    onClick={addSet(p)}
                  >
                    {t('edit', 'Edit')}
                  </Button>
                  <Button
                    secondary={true}
                    className={clsx(smallButton, dangerButton)}
                    onClick={deleteSet(p)}
                  >
                    {t('delete', 'Delete')}
                  </Button>
                </>
              }
            />
          ))
        )}
      </SettingsSection>
    </div>
  );
};
