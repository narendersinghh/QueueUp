import React, { FC, useCallback, useMemo } from 'react';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import useSWR from 'swr';
import { Button } from '@gitroom/react/form/button';
import clsx from 'clsx';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import { boolean, object, string } from 'yup';
import { FormProvider, useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { Textarea } from '@gitroom/react/form/textarea';
import { Select } from '@gitroom/react/form/select';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { deleteDialog } from '@gitroom/react/helpers/delete.dialog';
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
export const SignaturesComponent: FC<{
  appendSignature?: (value: string) => void;
}> = (props) => {
  const { appendSignature } = props;
  const t = useT();
  const fetch = useFetch();
  const modal = useModals();
  const toaster = useToaster();
  const request = useSettingsRequest();
  const load = useCallback(async () => {
    return (await fetch('/signatures')).json();
  }, []);
  const { data, mutate } = useSWR('signatures', load);
  const addSignature = useCallback(
    (data?: any) => () => {
      modal.openModal({
        title: data
          ? t('edit_signature', 'Edit signature')
          : t('add_signature', 'Add signature'),
        withCloseButton: true,
        children: <AddOrRemoveSignature data={data} reload={mutate} />,
      });
    },
    [mutate, t]
  );

  const deleteSignature = useCallback(
    (data: any) => async () => {
      if (
        await deleteDialog(
          t(
            'are_you_sure_you_want_to_delete',
            `Are you sure you want to delete?`,
            {
              name:
                data.content.length > 30
                  ? data.content.slice(0, 30) + '...'
                  : data.content,
              interpolation: { escapeValue: false },
            }
          )
        )
      ) {
        const deleted = await request(
          `/signatures/${data.id}`,
          { method: 'DELETE' },
          t('could_not_delete', 'It could not be deleted, try again')
        );
        mutate();
        if (!deleted) {
          return;
        }
        toaster.show(t('signature_deleted', 'Signature deleted'), 'success');
      }
    },
    [t]
  );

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
          help={{ guide: 'post-tools', topic: 'signatures' }}
          description={t(
            'signatures_description',
            'A signature is the text that ends your posts, like your website, phone number or slogan. Write it once and use it in every post.'
          )}
        />
      )}
      {!appendSignature && !!data && !data.length && (
        <SettingsSteps
          steps={[
            t('signatures_step_1', 'Write a signature here.'),
            t(
              'signatures_step_2',
              'Let QueueUp add it to every new post by itself.'
            ),
            t(
              'signatures_step_3',
              'Or add it to one post, with the signature button under the text.'
            ),
          ]}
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
                    {t('use_signature', 'Use signature')}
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
const AddOrRemoveSignature: FC<{
  data?: any;
  reload: () => void;
}> = (props) => {
  const { data, reload } = props;
  const t = useT();
  const toast = useToaster();
  const request = useSettingsRequest();
  const details = useMemo(
    () =>
      object().shape({
        content: string()
          .trim()
          .required(t('write_signature_first', 'Write a signature first')),
        autoAdd: boolean().required(),
      }),
    [t]
  );
  const form = useForm({
    resolver: yupResolver(details),
    values: {
      content: data?.content || '',
      autoAdd: data?.autoAdd || false,
    },
  });
  const modal = useModals();
  const callBack = useCallback(
    async (values: any) => {
      const saved = await request(
        data?.id ? `/signatures/${data.id}` : '/signatures',
        {
          method: data?.id ? 'PUT' : 'POST',
          body: JSON.stringify(values),
        },
        t('could_not_save', 'It could not be saved, try again')
      );
      if (!saved) {
        return;
      }
      toast.show(
        data?.id
          ? t('signature_updated', 'Signature updated')
          : t('signature_added', 'Signature added'),
        'success'
      );
      modal.closeCurrent();
      reload();
    },
    [data, modal]
  );

  return (
    <FormProvider {...form}>
      <form onSubmit={form.handleSubmit(callBack)}>
        <div className="relative flex gap-[16px] flex-col flex-1 pt-0">
          <Textarea
            label="Signature"
            translationKey="label_signature"
            name="content"
            placeholder={t('write_your_signature', 'Write your signature...')}
          />

          <Select
            label="Add it to new posts automatically?"
            translationKey="label_signature_automatic"
            {...form.register('autoAdd', {
              // it is a boolean until the select is changed
              setValueAs: (value) => value === 'true' || value === true,
            })}
          >
            <option value="false">
              {t('no', 'No')}
            </option>
            <option value="true">
              {t('yes', 'Yes')}
            </option>
          </Select>

          <Button type="submit" loading={form.formState.isSubmitting}>
            {t('save', 'Save')}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
};
