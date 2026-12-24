'use client';

import React, { FC, useCallback, useMemo, useState } from 'react';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import useSWR from 'swr';
import { Button } from '@gitroom/react/form/button';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import { Input } from '@gitroom/react/form/input';
import { FormProvider, useForm } from 'react-hook-form';
import { array, boolean, object, string } from 'yup';
import { yupResolver } from '@hookform/resolvers/yup';
import { Select } from '@gitroom/react/form/select';
import { PickPlatforms } from '@gitroom/frontend/components/launches/helpers/pick.platform.component';
import { useToaster } from '@gitroom/react/toaster/toaster';
import clsx from 'clsx';
import { deleteDialog } from '@gitroom/react/helpers/delete.dialog';
import { Textarea } from '@gitroom/react/form/textarea';
import { Slider } from '@gitroom/react/form/slider';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useSettingsRequest } from '@gitroom/frontend/components/settings/use.settings.request';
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
export const Autopost: FC = () => {
  const fetch = useFetch();
  const t = useT();
  const modal = useModals();
  const toaster = useToaster();
  const request = useSettingsRequest();
  const list = useCallback(async () => {
    return (await fetch('/autopost')).json();
  }, []);
  const { data, mutate } = useSWR('autopost', list);
  const addWebhook = useCallback(
    (data?: any) => () => {
      modal.openModal({
        title: data ? t('edit_feed', 'Edit feed') : t('add_feed', 'Add a feed'),
        withCloseButton: true,
        children: <AddOrEditWebhook data={data} reload={mutate} />,
      });
    },
    []
  );
  const deleteHook = useCallback(
    (data: any) => async () => {
      if (
        await deleteDialog(
          t(
            'are_you_sure_you_want_to_delete',
            `Are you sure you want to delete ${data.title}?`,
            { name: data.title, interpolation: { escapeValue: false } }
          )
        )
      ) {
        const deleted = await request(
          `/autopost/${data.id}`,
          { method: 'DELETE' },
          t('could_not_delete', 'It could not be deleted, try again')
        );
        mutate();
        if (!deleted) {
          return;
        }
        toaster.show(t('autopost_deleted', 'Auto post deleted'), 'success');
      }
    },
    []
  );
  const changeActive = useCallback(
    (data: any) => async (ac: 'on' | 'off') => {
      await request(
        `/autopost/${data.id}/active`,
        {
          body: JSON.stringify({
            active: ac === 'on',
          }),
          method: 'POST',
        },
        t('could_not_save', 'It could not be saved, try again')
      );
      mutate();
    },
    [mutate]
  );
  const addButton = (
    <Button className={smallButton} onClick={addWebhook()}>
      <span className="flex items-center gap-[6px]">
        <SettingsIcon name="plus" size={16} />
        {t('add_feed', 'Add a feed')}
      </span>
    </Button>
  );
  return (
    <div className="flex flex-col gap-[16px]">
      <SettingsHeader
        title={t('auto_post', 'Auto post')}
        help={{ guide: 'post-tools', topic: 'auto-post' }}
        description={t(
          'auto_post_description',
          'Follows a blog or news feed (RSS) and makes a draft of every new article. You check the drafts in the calendar and schedule them.'
        )}
      />
      {!!data && !data.length && (
        <SettingsSteps
          steps={[
            t(
              'auto_post_step_1',
              'Add the address of the feed and choose the channels.'
            ),
            t(
              'auto_post_step_2',
              'QueueUp looks for new articles and makes a draft of each.'
            ),
            t(
              'auto_post_step_3',
              'You check the draft in the calendar and schedule it.'
            ),
          ]}
        />
      )}
      <SettingsSection
        title={t('rss_feeds', 'RSS feeds')}
        action={!!data?.length && addButton}
      >
        {!data ? null : !data.length ? (
          <SettingsEmpty
            icon={<SettingsIcon name="autopost" />}
            title={t('no_autoposts_yet', 'No feeds yet')}
            description={t(
              'no_autoposts_description',
              'Add an RSS feed and new items will show up as drafts in your calendar.'
            )}
            action={addButton}
          />
        ) : (
          data.map((p: any) => (
            <SettingsItem
              key={p.id}
              title={p.title}
              meta={
                <SettingsBadge tone={p.active ? 'success' : 'neutral'}>
                  {p.active ? t('active', 'Active') : t('paused', 'Paused')}
                </SettingsBadge>
              }
              description={<span className="break-all">{p.url}</span>}
              actions={
                <>
                  <span className="flex items-center justify-center me-[6px] mobile:!flex-none">
                    <Slider
                      label={t('active', 'Active')}
                      value={p.active ? 'on' : 'off'}
                      onChange={changeActive(p)}
                      fill={true}
                    />
                  </span>
                  <Button
                    secondary={true}
                    className={smallButton}
                    onClick={addWebhook(p)}
                  >
                    {t('edit', 'Edit')}
                  </Button>
                  <Button
                    secondary={true}
                    className={clsx(smallButton, dangerButton)}
                    onClick={deleteHook(p)}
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
const getDetails = (t: (key: string, fallback: string) => string) =>
  object().shape({
    title: string().trim().required(t('enter_a_name', 'Enter a name')),
    content: string(),
    onSlot: boolean().required(),
    syncLast: boolean().required(),
    url: string()
      .trim()
      .required(t('paste_feed_address', 'Paste the address of the feed'))
      .url(t('not_a_full_address', 'This is not a full web address'))
      .matches(
        /^https:/i,
        t('address_starts_with_https', 'The address has to start with https://')
      ),
    active: boolean().required(),
    addPicture: boolean().required(),
    generateContent: boolean().required(),
    integrations: array().of(
      object().shape({
        id: string().required(),
      })
    ),
  });
const getOptions = (t: (key: string, fallback: string) => string) => [
  {
    label: t('all_channels', 'All channels'),
    value: 'all',
  },
  {
    label: t('only_some_channels', 'Only some channels'),
    value: 'specific',
  },
];
const getOptionsChoose = (t: (key: string, fallback: string) => string) => [
  {
    label: t('yes', 'Yes'),
    value: true,
  },
  {
    label: t('no', 'No'),
    value: false,
  },
];
export const AddOrEditWebhook: FC<{
  data?: any;
  reload: () => void;
}> = (props) => {
  const { data, reload } = props;
  const fetch = useFetch();
  const t = useT();
  const options = getOptions(t);
  const optionsChoose = getOptionsChoose(t);
  const [allIntegrations, setAllIntegrations] = useState(
    (JSON.parse(data?.integrations || '[]')?.length || 0) > 0
      ? options[1]
      : options[0]
  );
  const modal = useModals();
  const toast = useToaster();
  const request = useSettingsRequest();
  const details = useMemo(() => getDetails(t), [t]);
  const form = useForm({
    resolver: yupResolver(details),
    mode: 'onTouched',
    values: {
      title: data?.title || '',
      content: data?.content || '',
      onSlot: data?.onSlot || false,
      syncLast: data?.syncLast || false,
      url: data?.url || '',
      // eslint-disable-next-line no-prototype-builtins
      active: data?.hasOwnProperty?.('active') ? data?.active : true,
      addPicture: data?.addPicture || false,
      // eslint-disable-next-line no-prototype-builtins
      generateContent: data?.hasOwnProperty?.('generateContent')
        ? data?.generateContent
        : true,
      integrations: JSON.parse(data?.integrations || '[]') || [],
    },
  });
  const generateContent = form.watch('generateContent');
  const url = form.watch('url');
  const newFeed = !data?.id || url.trim() !== data.url;
  const integrations = form.watch('integrations');
  const integration = useCallback(async () => {
    return (await fetch('/integrations/list')).json();
  }, []);
  const changeIntegration = useCallback(
    (e: React.ChangeEvent<HTMLSelectElement>) => {
      const findValue = options.find(
        (option) => option.value === e.target.value
      )!;
      setAllIntegrations(findValue);
      if (findValue.value === 'all') {
        form.setValue('integrations', []);
      }
    },
    []
  );
  const { data: dataList, isLoading } = useSWR('integrations', integration, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    revalidateOnMount: true,
    refreshWhenHidden: false,
    refreshWhenOffline: false,
  });
  const callBack = useCallback(
    async (values: any) => {
      // a new address is read first: it shows that the feed works, and which
      // item is the newest one so only later ones become drafts
      let lastUrl: string | undefined;
      if (newFeed) {
        const feed = await request(
          `/autopost/send?url=${encodeURIComponent(values.url)}`,
          { method: 'POST' },
          t('could_not_use_rss_feed', 'Could not use this RSS feed')
        );
        if (!feed) {
          return;
        }
        if (!feed.success) {
          form.setError('url', {
            message: t(
              'rss_feed_not_found',
              'There is no RSS feed at this address'
            ),
          });
          return;
        }
        lastUrl = values.syncLast ? '' : feed.url || '';
      }
      const saved = await request(
        data?.id ? `/autopost/${data.id}` : '/autopost',
        {
          method: data?.id ? 'PUT' : 'POST',
          body: JSON.stringify({
            ...values,
            integrations: values.integrations.map((p: any) => ({ id: p.id })),
            // left out it stays as it is, the newest item is not posted again
            lastUrl,
          }),
        },
        t('could_not_save', 'It could not be saved, try again')
      );
      if (!saved) {
        return;
      }
      toast.show(
        data?.id
          ? t('autopost_updated', 'Autopost updated')
          : t('autopost_added', 'Autopost added'),
        'success'
      );
      modal.closeAll();
      reload();
    },
    [data, newFeed, reload]
  );

  return (
    <FormProvider {...form}>
      <form onSubmit={form.handleSubmit(callBack)}>
        <div className="relative flex gap-[20px] flex-col flex-1 pt-0">
          <div>
            <Input
              label="Name"
              translationKey="label_name"
              placeholder={t('autopost_name_placeholder', 'e.g. Company blog')}
              {...form.register('title')}
            />
            <Input
              label="Address of the RSS feed"
              translationKey="label_rss_url"
              placeholder="https://example.com/feed"
              {...form.register('url')}
            />
            <Select
              label="Text of the post"
              translationKey="label_autopost_text"
              {...form.register('generateContent', {
                setValueAs: (value) => value === 'true' || value === true,
              })}
            >
              <option value="true">
                {t('autopost_text_ai', 'AI writes it from the article')}
              </option>
              <option value="false">
                {t('autopost_text_own', 'Always the same text, I write it')}
              </option>
            </Select>
            {!generateContent && (
              <Textarea
                label="Post content"
                translationKey="post_content"
                name="content"
                placeholder={t(
                  'autopost_text_placeholder',
                  'New on our blog! The link of the article is added below your text.'
                )}
              />
            )}
            <Select
              label="Make a picture with AI"
              translationKey="label_autopost_picture"
              {...form.register('addPicture', {
                setValueAs: (value) => value === 'true' || value === true,
              })}
            >
              {optionsChoose.map((option) => (
                <option key={String(option.value)} value={String(option.value)}>
                  {option.label}
                </option>
              ))}
            </Select>
            <Select
              value={allIntegrations.value}
              name="integrations"
              label="Channels"
              translationKey="label_channels"
              disableForm={true}
              onChange={changeIntegration}
            >
              {options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
            {allIntegrations.value === 'specific' && (
              <div className="mb-[16px]">
                {dataList && !isLoading && (
                  <PickPlatforms
                    integrations={dataList.integrations}
                    selectedIntegrations={integrations as any[]}
                    onChange={(e) => form.setValue('integrations', e)}
                    singleSelect={false}
                    toolTip={true}
                  />
                )}
                {!integrations?.length && (
                  <div className="text-[12px] text-textItemBlur mt-[8px]">
                    {t(
                      'pick_at_least_one_channel',
                      'Pick at least one channel'
                    )}
                  </div>
                )}
              </div>
            )}
            {newFeed && (
              <Select
                label="Start with"
                translationKey="label_autopost_start"
                {...form.register('syncLast', {
                  setValueAs: (value) => value === 'true' || value === true,
                })}
              >
                <option value="false">
                  {t('autopost_start_next', 'The next new article')}
                </option>
                <option value="true">
                  {t('autopost_start_now', 'The newest article, right away')}
                </option>
              </Select>
            )}
            <Button
              type="submit"
              className="mt-[12px]"
              loading={form.formState.isSubmitting}
              disabled={
                allIntegrations.value === 'specific' && !integrations?.length
              }
            >
              {t('save', 'Save')}
            </Button>
          </div>
        </div>
      </form>
    </FormProvider>
  );
};
