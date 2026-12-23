'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import {
  CustomVariables,
  useExtensionConnect,
} from '@gitroom/frontend/components/launches/add.provider.component';

// Signs a channel in again from any page, like the channel list of the calendar
export const useReconnectChannel = () => {
  const fetch = useFetch();
  const t = useT();
  const toaster = useToaster();
  const modal = useModals();
  const router = useRouter();
  const extensionConnect = useExtensionConnect();
  return useCallback(
    async (integration: {
      name: string;
      identifier: string;
      internalId?: string;
      isCustomFields?: boolean;
      isChromeExtension?: boolean;
      customFields?: any[];
    }) => {
      // no login page to go to: the credentials are entered again
      if (integration.isCustomFields) {
        modal.openModal({
          title: `${t('reconnect', 'Reconnect')} ${integration.name}`,
          withCloseButton: true,
          classNames: {
            modal: 'md',
          },
          children: (
            <CustomVariables
              identifier={integration.identifier}
              gotoUrl={(url: string) => router.push(url)}
              variables={integration.customFields || []}
            />
          ),
        });
        return;
      }

      if (integration.isChromeExtension) {
        await extensionConnect(integration.identifier, {
          refresh: integration.internalId,
        });
        return;
      }

      const { url, message } = await fetch(
        `/integrations/social/${integration.identifier}?refresh=${integration.internalId}`
      )
        .then((response) => response.json())
        .catch(() => ({} as any));
      if (!url) {
        // like a platform whose keys were removed from the server
        toaster.show(
          typeof message === 'string'
            ? message
            : t(
                'could_not_connect_to_platform',
                'Could not connect to the platform'
              ),
          'warning'
        );
        return;
      }
      window.location.href = url;
    },
    [extensionConnect, modal, router, t]
  );
};
