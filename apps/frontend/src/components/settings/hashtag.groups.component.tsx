'use client';

import React, { FC, useCallback, useMemo, useState } from 'react';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useSettingsRequest } from '@gitroom/frontend/components/settings/use.settings.request';
import useSWR from 'swr';
import clsx from 'clsx';
import { object, string } from 'yup';
import { FormProvider, useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { Button } from '@gitroom/react/form/button';
import { Input } from '@gitroom/react/form/input';
import { Select } from '@gitroom/react/form/select';
import { Textarea } from '@gitroom/react/form/textarea';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { deleteDialog } from '@gitroom/react/helpers/delete.dialog';
import {
  MAX_HASHTAGS,
  normalizeHashtags,
} from '@gitroom/helpers/utils/hashtags';
import {
  SettingsBadge,
  SettingsEmpty,
  SettingsHeader,
  SettingsIcon,
  SettingsItem,
  SettingsSection,
  SettingsSteps,
  dangerButton,
  smallButton,
} from '@gitroom/frontend/components/settings/settings.ui';

export interface HashtagGroup {
  id: string;
  name: string;
  hashtags: string;
  customerId: string | null;
  customer: { id: string; name: string } | null;
}

export const useHashtagGroups = (customer?: string) => {
  const fetch = useFetch();
  const load = useCallback(async () => {
    return (
      await fetch(
        `/hashtag-groups${
          customer ? `?customer=${encodeURIComponent(customer)}` : ''
        }`
      )
    ).json();
  }, [customer]);

  return useSWR<HashtagGroup[]>(
    customer ? `hashtag-groups-${customer}` : 'hashtag-groups',
    load
  );
};

const useCustomers = () => {
  const fetch = useFetch();
  const load = useCallback(async () => {
    return (await fetch('/integrations/customers')).json();
  }, []);

  return useSWR<{ id: string; name: string }[]>('/customers', load);
};

export const HashtagChips: FC<{ hashtags: string[] }> = ({ hashtags }) => {
  return (
    <div className="flex flex-wrap gap-[6px]">
      {hashtags.map((tag) => (
        <div
          key={tag}
          className="bg-newBgLineColor rounded-[6px] px-[8px] py-[2px] text-[12px] text-newTextColor/80"
        >
          {tag}
        </div>
      ))}
    </div>
  );
};

export const HashtagGroupsComponent: FC<{
  customer?: string;
  appendHashtags?: (hashtags: string[]) => void;
  // the hashtags of the open post, to save them as a group
  postHashtags?: string[];
}> = (props) => {
  const { customer, appendHashtags, postHashtags } = props;
  const fetch = useFetch();
  const modal = useModals();
  const toaster = useToaster();
  const t = useT();
  const [search, setSearch] = useState('');
  const request = useSettingsRequest();
  const { data, mutate } = useHashtagGroups(customer);

  const list = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (data || []).filter(
      (p) =>
        !query ||
        p.name.toLowerCase().includes(query) ||
        p.hashtags.toLowerCase().includes(query)
    );
  }, [data, search]);

  const addGroup = useCallback(
    (group?: HashtagGroup, hashtags?: string[]) => () => {
      modal.openModal({
        title: group
          ? t('edit_hashtag_group', 'Edit hashtag group')
          : t('add_hashtag_group', 'Add hashtag group'),
        withCloseButton: true,
        children: (
          <AddOrEditHashtagGroup
            data={group}
            hashtags={hashtags}
            customer={customer}
            reload={mutate}
          />
        ),
      });
    },
    [mutate, t]
  );

  const deleteGroup = useCallback(
    (group: HashtagGroup) => async () => {
      if (
        await deleteDialog(
          t(
            'are_you_sure_you_want_to_delete',
            `Are you sure you want to delete ${group.name}?`,
            { name: group.name, interpolation: { escapeValue: false } }
          )
        )
      ) {
        const deleted = await request(
          `/hashtag-groups/${group.id}`,
          { method: 'DELETE' },
          t('could_not_delete', 'It could not be deleted, try again')
        );
        mutate();
        if (!deleted) {
          return;
        }
        toaster.show(
          t('hashtag_group_deleted', 'Hashtag group deleted successfully'),
          'success'
        );
      }
    },
    [mutate, t]
  );

  const addButton = (
    <Button className={smallButton} onClick={addGroup()}>
      <span className="flex items-center gap-[6px]">
        <SettingsIcon name="plus" size={16} />
        {t('add_a_hashtag_group', 'Add a hashtag group')}
      </span>
    </Button>
  );

  return (
    <div className="flex flex-col gap-[16px]">
      {!appendHashtags && (
        <SettingsHeader
          title={t('hashtag_groups', 'Hashtag groups')}
          help={{ guide: 'post-tools', topic: 'hashtag-groups' }}
          description={t(
            'hashtag_groups_explained',
            'A hashtag group is a list of hashtags with a name, like "Summer sale". Save it once, for all your clients or for one of them, and you never have to type or look up those hashtags again.'
          )}
        />
      )}
      {!appendHashtags && !!data && !data.length && (
        <SettingsSteps
          steps={[
            t(
              'hashtag_groups_step_1',
              'Save the hashtags you use often as a group.'
            ),
            t(
              'hashtag_groups_step_2',
              'Write a post and choose "Hashtags" under the text.'
            ),
            t(
              'hashtag_groups_step_3',
              'Pick a group. Its hashtags are added to the post.'
            ),
          ]}
        />
      )}
      {!!appendHashtags && !!postHashtags?.length && (
        <SettingsSection>
          <SettingsItem
            title={t('hashtags_of_this_post', 'Hashtags of this post')}
            description={
              <div className="pt-[4px]">
                <HashtagChips hashtags={postHashtags} />
              </div>
            }
            actions={
              <Button
                secondary={true}
                className={smallButton}
                onClick={addGroup(undefined, postHashtags)}
              >
                {t('save_as_group', 'Save as a group')}
              </Button>
            }
          />
        </SettingsSection>
      )}
      <SettingsSection
        title={t('your_hashtag_groups', 'Your hashtag groups')}
        action={!!data?.length && addButton}
      >
        {!!data?.length && (
          <div className="pt-[16px] pb-[4px]">
            <Input
              label=""
              name="search"
              disableForm={true}
              removeError={true}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('search_hashtag_groups', 'Search hashtag groups')}
            />
          </div>
        )}
        {!!data && !data.length && (
          <SettingsEmpty
            icon={<SettingsIcon name="hashtag_groups" />}
            title={t('no_hashtag_groups_yet', 'No hashtag groups yet')}
            description={t(
              'no_hashtag_groups_description',
              'Group the hashtags you use often and add them to a post in one click.'
            )}
            action={addButton}
          />
        )}
        {!!data && !list.length && !!search && (
          <div className="py-[20px] text-[14px] text-textItemBlur">
            {t('no_hashtag_groups_found', 'No hashtag groups found')}
          </div>
        )}
        {list.map((p) => {
          const hashtags = p.hashtags.split(' ').filter((f) => f);
          return (
            <SettingsItem
              key={p.id}
              title={<span className="break-all">{p.name}</span>}
              meta={
                <>
                  <SettingsBadge tone={p.customer ? 'brand' : 'neutral'}>
                    {p.customer?.name || t('all_clients', 'All clients')}
                  </SettingsBadge>
                  <span className="text-[12px] text-textItemBlur">
                    {hashtags.length} {t('hashtags_count', 'Hashtags')}
                  </span>
                </>
              }
              description={
                <div className="pt-[4px]">
                  <HashtagChips hashtags={hashtags} />
                </div>
              }
              actions={
                <>
                  {!!appendHashtags && (
                    <Button
                      className={smallButton}
                      onClick={() => appendHashtags(hashtags)}
                    >
                      {t('use_hashtags', 'Use hashtags')}
                    </Button>
                  )}
                  <Button
                    secondary={true}
                    className={smallButton}
                    onClick={addGroup(p)}
                  >
                    {t('edit', 'Edit')}
                  </Button>
                  <Button
                    secondary={true}
                    className={clsx(smallButton, dangerButton)}
                    onClick={deleteGroup(p)}
                  >
                    {t('delete', 'Delete')}
                  </Button>
                </>
              }
            />
          );
        })}
      </SettingsSection>
    </div>
  );
};

const details = object().shape({
  name: string().trim().required().max(100),
  customerId: string(),
  hashtags: string().required(),
});

const AddOrEditHashtagGroup: FC<{
  data?: HashtagGroup;
  hashtags?: string[];
  customer?: string;
  reload: () => void;
}> = (props) => {
  const { data, hashtags, customer, reload } = props;
  const toast = useToaster();
  const fetch = useFetch();
  const modal = useModals();
  const t = useT();
  const { data: customers } = useCustomers();
  const form = useForm({
    resolver: yupResolver(details),
    values: {
      name: data?.name || '',
      customerId: (data ? data.customerId : customer) || '',
      hashtags: data?.hashtags || hashtags?.join(' ') || '',
    },
  });

  const text = form.watch('hashtags');
  const preview = useMemo(() => normalizeHashtags(text), [text]);
  const tooMany = preview.length > MAX_HASHTAGS;

  const callBack = useCallback(
    async (values: any) => {
      if (!preview.length || tooMany) {
        return;
      }

      const response = await fetch(
        data?.id ? `/hashtag-groups/${data.id}` : '/hashtag-groups',
        {
          method: data?.id ? 'PUT' : 'POST',
          body: JSON.stringify({
            name: values.name,
            customerId: values.customerId || undefined,
            hashtags: preview,
          }),
        }
      );

      if (response.status !== 200 && response.status !== 201) {
        const { message } = await response
          .json()
          .catch(() => ({ message: '' }));
        toast.show(
          (Array.isArray(message) ? message[0] : message) ||
            t('could_not_save_hashtag_group', 'Could not save the hashtag group'),
          'warning'
        );
        return;
      }

      toast.show(
        data?.id
          ? t('hashtag_group_updated', 'Hashtag group updated successfully')
          : t('hashtag_group_added', 'Hashtag group added successfully'),
        'success'
      );
      modal.closeCurrent();
      reload();
    },
    [data, modal, preview, tooMany, reload, t]
  );

  return (
    <FormProvider {...form}>
      <form onSubmit={form.handleSubmit(callBack)}>
        <div className="relative flex gap-[4px] flex-col flex-1 pt-0">
          <Input
            label="Name"
            translationKey="label_name"
            name="name"
            maxLength={100}
            placeholder={t('hashtag_group_name_placeholder', 'e.g. Summer sale')}
          />

          <Select
            label="Client"
            translationKey="client"
            name="customerId"
          >
            <option value="">{t('all_clients', 'All clients')}</option>
            {(customers || []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>

          <Textarea
            label="Hashtags"
            translationKey="label_hashtags"
            name="hashtags"
            className="!min-h-[100px]"
            placeholder={t(
              'hashtags_placeholder',
              '#marketing #socialmedia, or one per line'
            )}
          />

          <div className="flex flex-col gap-[8px]">
            <div
              className={clsx(
                'text-[12px]',
                tooMany ? 'text-red-600 dark:text-red-400' : 'text-textItemBlur'
              )}
            >
              {t('hashtags_count', 'Hashtags')}: {preview.length}/
              {MAX_HASHTAGS}
              {tooMany &&
                ` - ${t(
                  'too_many_hashtags',
                  'Instagram allows up to 30 hashtags in a post'
                )}`}
            </div>
            {!!preview.length && <HashtagChips hashtags={preview} />}
          </div>

          <Button
            type="submit"
            className="mt-[12px]"
            disabled={!preview.length || tooMany}
          >
            {t('save', 'Save')}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
};
