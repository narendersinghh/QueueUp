'use client';

import React, { FC, useCallback, useMemo, useState } from 'react';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import useSWR from 'swr';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { Button } from '@gitroom/react/form/button';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import { Input } from '@gitroom/react/form/input';
import { FormProvider, useForm } from 'react-hook-form';
import { array, object, string } from 'yup';
import { yupResolver } from '@hookform/resolvers/yup';
import { Select } from '@gitroom/react/form/select';
import { PickPlatforms } from '@gitroom/frontend/components/launches/helpers/pick.platform.component';
import { useToaster } from '@gitroom/react/toaster/toaster';
import clsx from 'clsx';
import { deleteDialog } from '@gitroom/react/helpers/delete.dialog';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useSettingsRequest } from '@gitroom/frontend/components/settings/use.settings.request';
import { useVariables } from '@gitroom/react/helpers/variable.context';
import {
  SettingsEmpty,
  SettingsHeader,
  SettingsIcon,
  SettingsItem,
  SettingsSection,
  dangerButton,
  smallButton,
} from '@gitroom/frontend/components/settings/settings.ui';

export const Webhooks: FC = () => {
  const fetch = useFetch();
  const request = useSettingsRequest();
  const { billingEnabled } = useVariables();
  const user = useUser();
  const modal = useModals();
  const toaster = useToaster();
  const t = useT();
  const list = useCallback(async () => {
    return (await fetch('/webhooks')).json();
  }, []);
  const { data, mutate } = useSWR('webhooks', list);
  const addWebhook = useCallback(
    (data?: any) => () => {
      modal.openModal({
        title: data
          ? t('update_webhook', 'Update webhook')
          : t('add_webhook', 'Add webhook'),
        withCloseButton: true,
        children: <AddOrEditWebhook data={data} reload={mutate} />,
      });
    },
    [t]
  );
  const deleteHook = useCallback(
    (data: any) => async () => {
      if (
        await deleteDialog(
          t(
            'are_you_sure_you_want_to_delete',
            `Are you sure you want to delete ${data.name}?`,
            { name: data.name, interpolation: { escapeValue: false } }
          )
        )
      ) {
        const deleted = await request(
          `/webhooks/${data.id}`,
          { method: 'DELETE' },
          t('could_not_delete', 'It could not be deleted, try again')
        );
        mutate();
        if (!deleted) {
          return;
        }
        toaster.show(
          t('webhook_deleted_successfully', 'Webhook deleted successfully'),
          'success'
        );
      }
    },
    []
  );

  const addButton = (
    <Button className={smallButton} onClick={addWebhook()}>
      <span className="flex items-center gap-[6px]">
        <SettingsIcon name="plus" size={16} />
        {t('add_a_webhook', 'Add a webhook')}
      </span>
    </Button>
  );

  return (
    <div className="flex flex-col gap-[16px]">
      <SettingsHeader
        title={t('webhooks', 'Webhooks')}
        help={{ guide: 'settings', topic: 'other-tools' }}
        description={t(
          'webhooks_description',
          'Tell another tool, like Zapier, Make or n8n, that a post was published.'
        )}
      />
      <SettingsSection
        title={t('your_webhooks', 'Your webhooks')}
        description={
          // without plans there is no limit to show
          billingEnabled
            ? t('webhooks_used', '{{used}} of {{total}} used', {
                used: data?.length || 0,
                total: user?.tier?.webhooks,
              })
            : undefined
        }
        action={!!data?.length && addButton}
      >
        {!data ? null : !data.length ? (
          <SettingsEmpty
            icon={<SettingsIcon name="webhooks" />}
            title={t('no_webhooks_yet', 'No webhooks yet')}
            description={t(
              'no_webhooks_description',
              'Add a URL and QueueUp will call it when a post is published.'
            )}
            action={addButton}
          />
        ) : (
          data.map((p: any) => (
            <SettingsItem
              key={p.id}
              title={p.name}
              description={<span className="break-all">{p.url}</span>}
              actions={
                <>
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
    name: string().trim().required(t('enter_a_name', 'Enter a name')),
    url: string()
      .trim()
      .required(t('paste_address', 'Paste the address'))
      .url(t('not_a_full_address', 'This is not a full web address'))
      .matches(
        /^https:/i,
        t('address_starts_with_https', 'The address has to start with https://')
      ),
    integrations: array(),
  });
const getWebhookOptions = (t: (key: string, fallback: string) => string) => [
  {
    label: t('all_channels', 'All channels'),
    value: 'all',
  },
  {
    label: t('only_some_channels', 'Only some channels'),
    value: 'specific',
  },
];
export const AddOrEditWebhook: FC<{
  data?: any;
  reload: () => void;
}> = (props) => {
  const { data, reload } = props;
  const fetch = useFetch();
  const t = useT();
  const options = getWebhookOptions(t);
  const [allIntegrations, setAllIntegrations] = useState(
    (data?.integrations?.length || 0) > 0 ? options[1] : options[0]
  );
  const modal = useModals();
  const toast = useToaster();
  const request = useSettingsRequest();
  const [testing, setTesting] = useState(false);
  const details = useMemo(() => getDetails(t), [t]);
  const form = useForm({
    resolver: yupResolver(details),
    mode: 'onTouched',
    values: {
      name: data?.name || '',
      url: data?.url || '',
      integrations: data?.integrations?.map((p: any) => p.integration) || [],
    },
  });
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
      const saved = await request(
        '/webhooks',
        {
          method: data?.id ? 'PUT' : 'POST',
          body: JSON.stringify({
            ...(data?.id
              ? {
                  id: data.id,
                }
              : {}),
            ...values,
          }),
        },
        t('could_not_save', 'It could not be saved, try again')
      );
      if (!saved) {
        return;
      }
      toast.show(
        data?.id
          ? t('webhook_updated_successfully', 'Webhook updated successfully')
          : t('webhook_added_successfully', 'Webhook added successfully'),
        'success'
      );
      modal.closeAll();
      reload();
    },
    [data, integrations]
  );
  const sendTest = useCallback(async () => {
    const url = form.getValues('url');
    setTesting(true);
    const result = await request(
      `/webhooks/send?url=${encodeURIComponent(url)}`,
      {
        method: 'POST',
        body: JSON.stringify([
          {
            id: 'cm6tcts4f0005qcwit25cis26',
            content: 'This is the first post to instagram',
            publishDate: '2025-02-06T13:09:00.000Z',
            releaseURL: 'https://facebook.com/release/release',
            state: 'PUBLISHED',
            integration: {
              id: 'cm6s4uyou0001i2r47pxix6z1',
              name: 'test',
              providerIdentifier: 'instagram',
              picture: 'https://uploads.gitroom.com/F6LSCD8wrrQ.jpeg',
              type: 'social',
            },
          },
          {
            id: 'cm6tcts4f0005qcwit25cis26',
            content: 'This is the second post to facebook',
            publishDate: '2025-02-06T13:09:00.000Z',
            releaseURL: 'https://facebook.com/release2/release2',
            state: 'PUBLISHED',
            integration: {
              id: 'cm6s4uyou0001i2r47pxix6z1',
              name: 'test2',
              providerIdentifier: 'facebook',
              picture: 'https://uploads.gitroom.com/F6LSCD8wrrQ.jpeg',
              type: 'social',
            },
          },
        ]),
      },
      t('webhook_test_failed', 'The test could not be sent, try again')
    );
    setTesting(false);
    if (!result) {
      return;
    }
    toast.show(
      result.send
        ? t('webhook_test_received', 'The test arrived')
        : result.status
        ? t(
            'webhook_test_refused',
            'The address answered with an error ({{status}})',
            { status: result.status }
          )
        : t('webhook_test_no_answer', 'Nothing answers at this address'),
      result.send ? 'success' : 'warning'
    );
  }, []);

  return (
    <FormProvider {...form}>
      <form onSubmit={form.handleSubmit(callBack)}>
        <div className="relative flex gap-[20px] flex-col flex-1 rounded-[4px] pt-0">
          <div>
            <Input
              label="Name"
              translationKey="label_name"
              {...form.register('name')}
            />
            <Input
              label="URL"
              translationKey="label_url"
              {...form.register('url')}
            />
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
            <div className="flex gap-[10px]">
              <Button
                type="submit"
                className="mt-[24px]"
                loading={form.formState.isSubmitting}
                disabled={
                  !form.formState.isValid ||
                  (allIntegrations.value === 'specific' &&
                    !integrations?.length)
                }
              >
                {t('save', 'Save')}
              </Button>
              <Button
                type="button"
                secondary={true}
                className="mt-[24px]"
                onClick={sendTest}
                disabled={
                  testing ||
                  !form.formState.isValid ||
                  (allIntegrations.value === 'specific' &&
                    !integrations?.length)
                }
              >
                {t('send_test', 'Send test')}
              </Button>
            </div>
          </div>
        </div>
      </form>
    </FormProvider>
  );
};
