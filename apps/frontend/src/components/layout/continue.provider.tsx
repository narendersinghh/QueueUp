import React, { FC, useCallback, useEffect, useMemo, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { TopTitle } from '@gitroom/frontend/components/launches/helpers/top.title.component';
import { IntegrationContext } from '@gitroom/frontend/components/launches/helpers/use.integration';
import dayjs from 'dayjs';
import useSWR, { useSWRConfig } from 'swr';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { continueProviderList } from '@gitroom/frontend/components/new-launch/providers/continue-provider/list';
import { newDayjs } from '@gitroom/frontend/components/layout/set.timezone';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import { useToaster } from '@gitroom/react/toaster/toaster';
export const Null: FC<{
  onSave: (data: any) => Promise<void>;
  existingId: string[];
  connectedId?: string[];
  brokenId?: string[];
}> = () => null;
export const ContinueProvider: FC = () => {
  const { mutate } = useSWRConfig();
  const fetch = useFetch();
  const searchParams = useSearchParams();
  const added = searchParams.get('added');
  const continueId = searchParams.get('continue');
  const router = useRouter();
  const load = useCallback(async (path: string) => {
    const list = (await (await fetch(path)).json()).integrations;
    return list;
  }, []);
  const { data: integrations, isLoading } = useSWR('/integrations/list', load, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    revalidateOnMount: true,
    refreshWhenHidden: false,
    refreshWhenOffline: false,
    fallbackData: [],
  });
  const refreshList = useCallback(() => {
    mutate('/integrations/list');
    const url = new URL(window.location.href);
    url.searchParams.delete('added');
    url.searchParams.delete('continue');
    router.push(url.toString());
  }, []);
  const Provider = useMemo(() => {
    if (!added) {
      return Null;
    }
    return (
      continueProviderList[added as keyof typeof continueProviderList] || Null
    );
  }, [added]);

  // the modal reads the channels once when it opens: wait for them
  if (!added || !continueId || !integrations || isLoading) {
    return null;
  }

  return (
    <ContinueModal
      refreshList={refreshList}
      added={added}
      continueId={continueId}
      // another provider's channel with the same id can't be saved, this
      // provider's channels are offered again to reconnect them
      integrations={integrations
        .filter((p: any) => p.identifier !== added)
        .map((p: any) => p.internalId)}
      connected={integrations
        .filter((p: any) => p.identifier === added)
        .map((p: any) => p.internalId)}
      broken={integrations
        .filter((p: any) => p.identifier === added && p.refreshNeeded)
        .map((p: any) => p.internalId)}
      provider={Provider}
    />
  );
};

const ModalContent: FC<{
  continueId: string;
  added: any;
  provider: any;
  closeModal: () => void;
  integrations: string[];
  connected: string[];
  broken: string[];
}> = ({
  continueId,
  added,
  provider: Provider,
  closeModal,
  integrations,
  connected,
  broken,
}) => {
  const fetch = useFetch();
  const toaster = useToaster();

  const onSave = useCallback(
    async (data: any) => {
      const response = await fetch(
        `/integrations/provider/${continueId}/connect`,
        {
          method: 'POST',
          body: JSON.stringify(data),
        }
      );
      // several pages picked: the ones the platform refused are named
      const result = await response.json().catch((): null => null);
      if (result?.failed?.length) {
        toaster.show(
          `${result.failed.length} of ${
            result.failed.length + result.saved
          } pages were not added: ${result.failed.join('; ')}`,
          'warning'
        );
      }
      closeModal();
    },
    [continueId, closeModal]
  );

  return (
    <IntegrationContext.Provider
      value={{
        date: newDayjs(),
        value: [],
        allIntegrations: [],
        integration: {
          editor: 'normal',
          additionalSettings: '',
          display: '',
          time: [
            {
              time: 0,
            },
          ],
          id: continueId,
          type: '',
          name: '',
          picture: '',
          inBetweenSteps: true,
          changeNickName: false,
          changeProfilePicture: false,
          identifier: added,
        },
      }}
    >
      <Provider
        onSave={onSave}
        existingId={integrations}
        connectedId={connected}
        brokenId={broken}
      />
    </IntegrationContext.Provider>
  );
};

const ContinueModal: FC<{
  continueId: string;
  added: any;
  provider: any;
  integrations: string[];
  connected: string[];
  broken: string[];
  refreshList: () => void;
}> = (props) => {
  const modals = useModals();
  const fetch = useFetch();
  const saved = useRef(false);

  useEffect(() => {
    modals.openModal({
      title: 'Configure Channel',
      // closed without picking a page: the channel waiting for it is removed
      // instead of staying in the list with an error
      onClose: async () => {
        if (saved.current) {
          return;
        }
        await fetch(`/integrations/provider/${props.continueId}/connect`, {
          method: 'DELETE',
        }).catch(() => {});
        props.refreshList();
      },
      children: (close) => (
        <ModalContent
          {...props}
          closeModal={() => {
            saved.current = true;
            props.refreshList();
            close();
          }}
        />
      ),
    });
  }, []);

  return null;
};
