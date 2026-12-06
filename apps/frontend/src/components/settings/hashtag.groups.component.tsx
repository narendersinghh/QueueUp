'use client';

import React, { FC, useCallback, useMemo, useState } from 'react';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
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
          className="bg-newColColor rounded-[6px] px-[8px] py-[2px] text-[12px] text-newTextColor/80"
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
}> = (props) => {
  const { customer, appendHashtags } = props;
  const fetch = useFetch();
  const modal = useModals();
  const toaster = useToaster();
  const t = useT();
  const [search, setSearch] = useState('');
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
    (group?: HashtagGroup) => () => {
      modal.openModal({
        title: group
          ? t('edit_hashtag_group', 'Edit Hashtag Group')
          : t('add_hashtag_group', 'Add Hashtag Group'),
        withCloseButton: true,
        children: <AddOrEditHashtagGroup data={group} reload={mutate} />,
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
            { name: group.name }
          )
        )
      ) {
        await fetch(`/hashtag-groups/${group.id}`, {
          method: 'DELETE',
        });
        mutate();
        toaster.show(
          t('hashtag_group_deleted', 'Hashtag group deleted successfully'),
          'success'
        );
      }
    },
    [mutate, t]
  );

  return (
    <div className="flex flex-col">
      <h3 className="text-[20px]">{t('hashtag_groups', 'Hashtag groups')}</h3>
      <div className="text-customColor18 mt-[4px]">
        {t(
          'hashtag_groups_description',
          'Save sets of hashtags, for all your customers or for one of them, and add them to your posts in one click.'
        )}
      </div>
      <div className="my-[16px] mt-[16px] bg-sixth border-fifth items-center border rounded-[4px] p-[24px] mobile:p-[12px] flex gap-[24px]">
        <div className="flex flex-col w-full gap-[12px]">
          {!!data?.length && (
            <Input
              label=""
              name="search"
              disableForm={true}
              removeError={true}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              // the settings are a form, searching should not submit it
              onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
              placeholder={t('search_hashtag_groups', 'Search hashtag groups')}
            />
          )}
          {!!data && !list.length && !!search && (
            <div className="text-[14px] text-newTextColor/60">
              {t('no_hashtag_groups_found', 'No hashtag groups found')}
            </div>
          )}
          {list.map((p) => {
            const hashtags = p.hashtags.split(' ').filter((f) => f);
            return (
              <div
                key={p.id}
                className="flex mobile:flex-col gap-[12px] p-[12px] rounded-[8px] border border-newTableBorder"
              >
                <div className="flex flex-col flex-1 min-w-0 gap-[8px]">
                  <div className="flex flex-wrap items-center gap-[8px]">
                    <div className="text-[14px] font-[600] break-all">
                      {p.name}
                    </div>
                    <div className="text-[12px] border border-newTableBorder rounded-full px-[8px]">
                      {p.customer?.name ||
                        t('all_customers', 'All customers')}
                    </div>
                    <div className="text-[12px] text-newTextColor/60">
                      # {hashtags.length}
                    </div>
                  </div>
                  <HashtagChips hashtags={hashtags} />
                </div>
                <div className="flex items-start gap-[8px] mobile:w-full">
                  {!!appendHashtags && (
                    <Button
                      className="mobile:flex-1 mobile:px-[12px]"
                      onClick={() => appendHashtags(hashtags)}
                    >
                      {t('use_hashtags', 'Use hashtags')}
                    </Button>
                  )}
                  <Button
                    className="mobile:flex-1 mobile:px-[12px]"
                    onClick={addGroup(p)}
                  >
                    {t('edit', 'Edit')}
                  </Button>
                  <Button
                    className="mobile:flex-1 mobile:px-[12px]"
                    onClick={deleteGroup(p)}
                  >
                    {t('delete', 'Delete')}
                  </Button>
                </div>
              </div>
            );
          })}
          <div>
            <Button onClick={addGroup()} className="mobile:w-full">
              {t('add_a_hashtag_group', 'Add a hashtag group')}
            </Button>
          </div>
        </div>
      </div>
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
  reload: () => void;
}> = (props) => {
  const { data, reload } = props;
  const toast = useToaster();
  const fetch = useFetch();
  const modal = useModals();
  const t = useT();
  const { data: customers } = useCustomers();
  const form = useForm({
    resolver: yupResolver(details),
    values: {
      name: data?.name || '',
      customerId: data?.customerId || '',
      hashtags: data?.hashtags || '',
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
        <div className="relative flex gap-[12px] flex-col flex-1 rounded-[4px] pt-0">
          <Input
            label="Name"
            translationKey="label_name"
            name="name"
            maxLength={100}
            placeholder={t('hashtag_group_name_placeholder', 'e.g. Summer sale')}
          />

          <Select
            label="Customer"
            translationKey="label_customer"
            name="customerId"
          >
            <option value="">{t('all_customers', 'All customers')}</option>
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
                tooMany ? 'text-[#FF3F3F]' : 'text-newTextColor/60'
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

          <Button type="submit" disabled={!preview.length || tooMany}>
            {t('save', 'Save')}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
};
