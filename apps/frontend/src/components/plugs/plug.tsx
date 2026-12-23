'use client';

import {
  PlugSettings,
  PlugsInterface,
  usePlugs,
} from '@gitroom/frontend/components/plugs/plugs.context';
import { Button } from '@gitroom/react/form/button';
import React, { FC, useCallback, useEffect, useMemo, useState } from 'react';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import useSWR from 'swr';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import { FormProvider, SubmitHandler, useForm } from 'react-hook-form';
import { Input } from '@gitroom/react/form/input';
import { Textarea } from '@gitroom/react/form/textarea';
import clsx from 'clsx';
import { deleteDialog } from '@gitroom/react/helpers/delete.dialog';
import {
  dangerButton,
  smallButton,
} from '@gitroom/frontend/components/settings/settings.ui';
import { string, object } from 'yup';
import { yupResolver } from '@hookform/resolvers/yup';
import { Slider } from '@gitroom/react/form/slider';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useSettingsRequest } from '@gitroom/frontend/components/settings/use.settings.request';
export function convertBackRegex(s: string) {
  const matches = s.match(/\/(.*)\/([a-z]*)/);
  const pattern = matches?.[1] || '';
  const flags = matches?.[2] || '';
  return new RegExp(pattern, flags);
}
export const PlugPop: FC<{
  plug: PlugsInterface;
  settings: PlugSettings;
  reload: () => void;
  data?: {
    activated: boolean;
    data: string;
    id: string;
    integrationId: string;
    organizationId: string;
    plugFunction: string;
  };
}> = (props) => {
  const { plug, settings, reload, data } = props;
  const { closeAll } = useModals();
  const t = useT();
  const request = useSettingsRequest();
  const toaster = useToaster();
  const values = useMemo(() => {
    if (!data?.data) {
      return {};
    }
    return JSON.parse(data.data).reduce((acc: any, current: any) => {
      return {
        ...acc,
        [current.name]: current.value,
      };
    }, {} as any);
  }, []);
  const yupSchema = useMemo(() => {
    return object(
      plug.fields.reduce((acc, field) => {
        return {
          ...acc,
          [field.name]: field.validation
            ? string()
                .required(t('fill_this_in', 'Fill this in'))
                .matches(convertBackRegex(field.validation), {
                  message: t(
                    'does_not_look_right',
                    'This does not look right, check it'
                  ),
                })
            : null,
        };
      }, {})
    );
  }, []);
  const form = useForm({
    resolver: yupResolver(yupSchema),
    values,
    mode: 'all',
  });
  const submit: SubmitHandler<any> = useCallback(
    async (data) => {
      const saved = await request(
        `/integrations/${settings.providerId}/plugs`,
        {
          method: 'POST',
          body: JSON.stringify({
            func: plug.methodName,
            fields: Object.keys(data).map((key) => ({
              name: key,
              value: data[key],
            })),
          }),
        },
        t('could_not_save', 'It could not be saved, try again')
      );
      if (!saved) {
        return;
      }
      toaster.show(t('auto_action_saved', 'Auto action saved'), 'success');
      reload();
      closeAll();
    },
    [reload]
  );

  return (
    <FormProvider {...form}>
      <form onSubmit={form.handleSubmit(submit)}>
        <div className="relative mx-auto">
          <div className="mb-[16px] text-[14px] text-textItemBlur">
            {plug.description}
          </div>
          <div>
            {plug.fields.map((field) => (
              <div key={field.name}>
                {field.type === 'richtext' ? (
                  <Textarea
                    name={field.name}
                    label={field.description}
                    placeholder={field.placeholder}
                  />
                ) : (
                  <Input
                    name={field.name}
                    label={field.description}
                    className="w-full"
                    placeholder={field.placeholder}
                    type={field.type}
                  />
                )}
              </div>
            ))}
          </div>
          <div className="mt-[12px]">
            <Button type="submit" loading={form.formState.isSubmitting}>
              {data ? t('save', 'Save') : t('turn_on', 'Turn on')}
            </Button>
          </div>
        </div>
      </form>
    </FormProvider>
  );
};
export const PlugItem: FC<{
  plug: PlugsInterface;
  addPlug: (data: any) => void;
  reload: () => void;
  data?: {
    activated: boolean;
    data: string;
    id: string;
    integrationId: string;
    organizationId: string;
    plugFunction: string;
  };
}> = (props) => {
  const { plug, addPlug, reload, data } = props;
  const [activated, setActivated] = useState(!!data?.activated);
  useEffect(() => {
    setActivated(!!data?.activated);
  }, [data?.activated]);
  const t = useT();
  const toaster = useToaster();
  const request = useSettingsRequest();
  const changeActivated = useCallback(
    async (status: 'on' | 'off') => {
      setActivated(status === 'on');
      const saved = await request(
        `/integrations/plugs/${data?.id}/activate`,
        {
          body: JSON.stringify({
            status: status === 'on',
          }),
          method: 'PUT',
        },
        t('could_not_save', 'It could not be saved, try again')
      );
      if (!saved) {
        setActivated(status !== 'on');
        return;
      }
      reload();
    },
    [data?.id, reload]
  );
  const deletePlug = useCallback(async () => {
    if (
      !(await deleteDialog(
        t(
          'are_you_sure_you_want_to_delete',
          `Are you sure you want to delete ${plug.title}?`,
          { name: plug.title, interpolation: { escapeValue: false } }
        )
      ))
    ) {
      return;
    }
    const deleted = await request(
      `/integrations/plugs/${data?.id}`,
      { method: 'DELETE' },
      t('could_not_delete', 'It could not be deleted, try again')
    );
    reload();
    if (deleted) {
      toaster.show(t('auto_action_deleted', 'Auto action deleted'), 'success');
    }
  }, [data?.id, plug.title, reload]);
  return (
    <div
      onClick={() => addPlug(data)}
      key={plug.title}
      className={clsx(
        'w-full min-h-[180px] mobile:min-h-0 rounded-[12px] border bg-newBgColorInner cursor-pointer transition-colors hover:border-newSep shadow-[0_1px_2px_rgba(16,24,40,0.04)]',
        activated ? 'border-btnPrimary' : 'border-newBorder'
      )}
    >
      <div
        key={plug.title}
        className="p-[20px] mobile:p-[16px] h-full flex flex-col flex-1 gap-[8px]"
      >
        <div className="flex items-start gap-[12px]">
          <div className="text-[14px] leading-[20px] font-[600] flex-1">
            {plug.title}
          </div>
          {!!data && (
            <div onClick={(e) => e.stopPropagation()}>
              <Slider
                label={plug.title}
                value={activated ? 'on' : 'off'}
                onChange={changeActivated}
                fill={true}
              />
            </div>
          )}
        </div>
        <div className="flex-1 text-[13px] leading-[19px] text-textItemBlur">
          {plug.description}
        </div>
        <div className="flex gap-[8px] mt-[8px]">
          <Button secondary={!!data} className={smallButton}>
            {!data ? t('set_up', 'Set up') : t('edit', 'Edit')}
          </Button>
          {!!data && (
            <Button
              secondary={true}
              className={clsx(smallButton, dangerButton)}
              onClick={(e) => {
                e.stopPropagation();
                deletePlug();
              }}
            >
              {t('delete', 'Delete')}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};
export const Plug = () => {
  const plug = usePlugs();
  const modals = useModals();
  const fetch = useFetch();
  const load = useCallback(async () => {
    return (await fetch(`/integrations/${plug.providerId}/plugs`)).json();
  }, [plug.providerId]);
  const { data, isLoading, mutate } = useSWR(`plugs-${plug.providerId}`, load);
  const addEditPlug = useCallback(
    (p: PlugsInterface) =>
      (data?: {
        activated: boolean;
        data: string;
        id: string;
        integrationId: string;
        organizationId: string;
        plugFunction: string;
      }) => {
        modals.openModal({
          withCloseButton: true,
          size: '500px',
          title: p.title,
          children: (
            <PlugPop
              plug={p}
              data={data}
              reload={mutate}
              settings={{
                identifier: plug.identifier,
                providerId: plug.providerId,
                name: plug.name,
              }}
            />
          ),
        });
      },
    [data]
  );
  if (isLoading) {
    return null;
  }
  return (
    <div className="grid grid-cols-3 tablet:grid-cols-2 mobile:!grid-cols-1 gap-[16px]">
      {plug.plugs.map((p) => (
        <PlugItem
          key={p.title + '-' + plug.providerId}
          addPlug={addEditPlug(p)}
          reload={mutate}
          plug={p}
          data={data?.find((a: any) => a.plugFunction === p.methodName)}
        />
      ))}
    </div>
  );
};
