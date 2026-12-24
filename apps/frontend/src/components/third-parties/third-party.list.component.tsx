'use client';

import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import useSWR from 'swr';
import React, { FC, ReactNode, useCallback, useState } from 'react';
import { Button } from '@gitroom/react/form/button';
import { useRouter } from 'next/navigation';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import { FieldValues, FormProvider, useForm } from 'react-hook-form';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { Input } from '@gitroom/react/form/input';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { ModalWrapperComponent } from '@gitroom/frontend/components/new-launch/modal.wrapper.component';

export const ApiModal: FC<{
  identifier: string;
  title: string;
  update: () => void;
}> = (props) => {
  const { title, identifier, update } = props;
  const fetch = useFetch();
  const router = useRouter();
  const modal = useModals();
  const toaster = useToaster();
  const [loading, setLoading] = useState(false);
  const closePopup = useCallback(() => {
    modal.closeAll();
  }, []);

  const methods = useForm({
    mode: 'onChange',
  });

  const close = useCallback(() => {
    if (closePopup) {
      return closePopup();
    }
    modal.closeAll();
  }, []);

  const submit = useCallback(
    async (data: FieldValues) => {
      setLoading(true);
      const add = await fetch(`/third-party/${identifier}`, {
        method: 'POST',
        body: JSON.stringify({
          api: data.api,
        }),
      });

      if (add.ok) {
        toaster.show('Integration added successfully', 'success');
        if (closePopup) {
          closePopup();
        } else {
          modal.closeAll();
        }
        router.refresh();
        if (update) update();
        return;
      }

      const { message } = await add.json().catch(() => ({ message: '' }));

      methods.setError('api', {
        message: [message].flat()[0] || 'This key did not work, check it',
      });

      setLoading(false);
    },
    [props]
  );

  const t = useT();

  return (
    <div className="relative">
      <FormProvider {...methods}>
        <form
          className="gap-[8px] flex flex-col"
          onSubmit={methods.handleSubmit(submit)}
        >
          <div className="pt-[10px]">
            <Input label="API Key" name="api" />
          </div>
          <div>
            <Button loading={loading} type="submit">
              {t('add_integration', 'Add integration')}
            </Button>
          </div>
        </form>
      </FormProvider>
    </div>
  );
};

export const ThirdPartyCard: FC<{
  identifier: string;
  title: string;
  description: string;
  onClick: () => void;
}> = ({ identifier, title, description, onClick }) => (
  <div
    onClick={onClick}
    className="w-full h-full p-[16px] text-[14px] bg-newBgColorInner border border-newBorder hover:border-newSep shadow-[0_1px_2px_rgba(16,24,40,0.04)] rounded-[12px] transition-colors text-newTextColor relative flex flex-col gap-[10px] cursor-pointer"
  >
    <div className="flex items-center gap-[12px]">
      <img
        className="w-[32px] h-[32px] rounded-[8px]"
        src={`/icons/third-party/${identifier}.png`}
        alt=""
      />
      <div className="flex-1 min-w-0 text-start text-[14px] font-[600] truncate">
        {title}
      </div>
      <Button
        type="button"
        secondary={true}
        className="!h-[32px] !px-[12px] !text-[13px] !rounded-[8px] !shadow-none"
      >
        Add
      </Button>
    </div>
    <div className="whitespace-pre-wrap text-start text-[13px] leading-[19px] text-textItemBlur">
      {description}
    </div>
  </div>
);

export const ThirdPartyListComponent: FC<{
  reload: () => void;
  // cards that are not connected with an API key
  children?: ReactNode;
}> = (props) => {
  const fetch = useFetch();
  const modals = useModals();
  const { reload } = props;

  const integrationsList = useCallback(async () => {
    return (await fetch('/third-party/list')).json();
  }, []);

  const { data } = useSWR('third-party-list', integrationsList, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    revalidateOnMount: true,
    refreshWhenHidden: false,
    refreshWhenOffline: false,
  });

  const addApiKey = useCallback(
    (title: string, identifier: string) => () => {
      modals.openModal({
        title: `Add API key for ${title}`,
        withCloseButton: false,
        children: (
          <ApiModal identifier={identifier} title={title} update={reload} />
        ),
      });
    },
    []
  );

  // Installed on the other platform, not connected here with an API key.
  // noopener: the page it ends on closes itself when it has an opener
  const install = useCallback(
    (installUrl: string) => () => {
      window.open(installUrl, '_blank', 'noopener,noreferrer');
    },
    []
  );

  return (
    <div className="grid grid-cols-3 tablet:grid-cols-2 mobile:!grid-cols-1 gap-[12px]">
      {props.children}
      {data?.map((p: any) => (
        <ThirdPartyCard
          key={p.identifier}
          identifier={p.identifier}
          title={p.title}
          description={p.description}
          onClick={
            p.installUrl
              ? install(p.installUrl)
              : addApiKey(p.title, p.identifier)
          }
        />
      ))}
    </div>
  );
};
