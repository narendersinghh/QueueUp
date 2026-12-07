import React, { FC, useCallback } from 'react';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import useSWR from 'swr';
import { Button } from '@gitroom/react/form/button';
import clsx from 'clsx';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import { TopTitle } from '@gitroom/frontend/components/launches/helpers/top.title.component';
import { array, boolean, object, string } from 'yup';
import { FormProvider, useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { CopilotTextarea } from '@copilotkit/react-textarea';
import { Select } from '@gitroom/react/form/select';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { deleteDialog } from '@gitroom/react/helpers/delete.dialog';
import {
  SettingsBadge,
  SettingsEmpty,
  SettingsHeader,
  SettingsIcon,
  SettingsItem,
  SettingsSection,
  dangerButton,
  smallButton,
} from '@gitroom/frontend/components/settings/settings.ui';
export const SignaturesComponent: FC<{
  appendSignature?: (value: string) => void;
}> = (props) => {
  const { appendSignature } = props;
  const fetch = useFetch();
  const modal = useModals();
  const toaster = useToaster();
  const load = useCallback(async () => {
    return (await fetch('/signatures')).json();
  }, []);
  const { data, mutate } = useSWR('signatures', load);
  const addSignature = useCallback(
    (data?: any) => () => {
      modal.openModal({
        title: data ? 'Edit Signature' : 'Add Signature',
        withCloseButton: true,
        children: <AddOrRemoveSignature data={data} reload={mutate} />,
      });
    },
    [mutate]
  );

  const deleteSignature = useCallback(
    (data: any) => async () => {
      if (
        await deleteDialog(
          t(
            'are_you_sure_you_want_to_delete',
            `Are you sure you want to delete?`,
            { name: data.content.slice(0, 15) + '...' }
          )
        )
      ) {
        await fetch(`/signatures/${data.id}`, {
          method: 'DELETE',
        });
        mutate();
        toaster.show('Signature deleted successfully', 'success');
      }
    },
    []
  );

  const t = useT();

  const addButton = (
    <Button className={smallButton} onClick={addSignature()}>
      <span className="flex items-center gap-[6px]">
        <SettingsIcon name="plus" size={16} />
        {t('add_a_signature', 'Add a signature')}
      </span>
    </Button>
  );

  return (
    <div className="flex flex-col gap-[16px]">
      {!appendSignature && (
        <SettingsHeader
          title={t('signatures', 'Signatures')}
          description={t(
            'you_can_add_signatures_to_your_account_to_be_used_in_your_posts',
            'You can add signatures to your account to be used in your posts.'
          )}
        />
      )}
      <SettingsSection
        title={t('your_signatures', 'Your signatures')}
        action={!!data?.length && addButton}
      >
        {!!data && !data.length && (
          <SettingsEmpty
            icon={<SettingsIcon name="signatures" />}
            title={t('no_signatures_yet', 'No signatures yet')}
            description={t(
              'no_signatures_description',
              'Write a sign-off once and add it to your posts, or have it added automatically.'
            )}
            action={addButton}
          />
        )}
        {data?.map((p: any) => (
          <SettingsItem
            key={p.id}
            title={
              <span className="line-clamp-1 break-all">{p.content}</span>
            }
            meta={
              !!p.autoAdd && (
                <SettingsBadge tone="brand">
                  {t('added_automatically', 'Added automatically')}
                </SettingsBadge>
              )
            }
            actions={
              <>
                {!!appendSignature && (
                  <Button
                    className={smallButton}
                    onClick={() => appendSignature(p.content)}
                  >
                    {t('use_signature', 'Use Signature')}
                  </Button>
                )}
                <Button
                  secondary={true}
                  className={smallButton}
                  onClick={addSignature(p)}
                >
                  {t('edit', 'Edit')}
                </Button>
                <Button
                  secondary={true}
                  className={clsx(smallButton, dangerButton)}
                  onClick={deleteSignature(p)}
                >
                  {t('delete', 'Delete')}
                </Button>
              </>
            }
          />
        ))}
      </SettingsSection>
    </div>
  );
};
const details = object().shape({
  content: string().required(),
  autoAdd: boolean().required(),
});
const AddOrRemoveSignature: FC<{
  data?: any;
  reload: () => void;
}> = (props) => {
  const { data, reload } = props;
  const toast = useToaster();
  const fetch = useFetch();
  const form = useForm({
    resolver: yupResolver(details),
    values: {
      content: data?.content || '',
      autoAdd: data?.autoAdd || false,
    },
  });
  const text = form.watch('content');
  const autoAdd = form.watch('autoAdd');
  const modal = useModals();
  const callBack = useCallback(
    async (values: any) => {
      await fetch(data?.id ? `/signatures/${data.id}` : '/signatures', {
        method: data?.id ? 'PUT' : 'POST',
        body: JSON.stringify(values),
      });
      toast.show(
        data?.id
          ? 'Signature updated successfully'
          : 'Signature added successfully',
        'success'
      );
      modal.closeCurrent();
      reload();
    },
    [data, modal]
  );

  const t = useT();

  return (
    <FormProvider {...form}>
      <form onSubmit={form.handleSubmit(callBack)}>
        <div className="relative flex gap-[16px] flex-col flex-1 pt-0">

          <div className="relative rounded-[10px] border border-newBorder bg-newBgColorInner overflow-hidden focus-within:border-btnPrimary">
            <CopilotTextarea
              disableBranding={true}
              className={clsx(
                '!min-h-40 !max-h-80 px-[12px] py-[10px] text-[14px] overflow-x-hidden scrollbar scrollbar-thumb-[#101EC5] bg-newBgColorInner outline-none'
              )}
              value={text}
              onChange={(e) => {
                form.setValue('content', e.target.value);
              }}
              placeholder="Write your signature..."
              autosuggestionsConfig={{
                textareaPurpose: `Assist me in writing social media signature`,
                chatApiConfigs: {},
              }}
            />
          </div>

          <Select
            label="Auto add signature?"
            translationKey="label_auto_add_signature"
            {...form.register('autoAdd', {
              setValueAs: (value) => value === 'true',
            })}
          >
            <option value="false">
              {t('no', 'No')}
            </option>
            <option value="true">
              {t('yes', 'Yes')}
            </option>
          </Select>

          <Button type="submit">{t('save', 'Save')}</Button>
        </div>
      </form>
    </FormProvider>
  );
};
