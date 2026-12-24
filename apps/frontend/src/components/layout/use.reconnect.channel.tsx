'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import {
  useDecisionModal,
  useModals,
} from '@gitroom/frontend/components/layout/new-modal';
import {
  CustomVariables,
  useExtensionConnect,
} from '@gitroom/frontend/components/launches/add.provider.component';
import { useUpdaterAccess } from '@gitroom/frontend/components/settings/updater.component';
import { platformName } from '@gitroom/frontend/components/reports/client.report.modal';

// Signs a channel in again from any page, like the channel list of the calendar
export const useReconnectChannel = () => {
  const fetch = useFetch();
  const t = useT();
  const decision = useDecisionModal();
  const modal = useModals();
  const router = useRouter();
  const extensionConnect = useExtensionConnect();
  const { data: updaterAccess } = useUpdaterAccess();
  const isInstanceAdmin = !!updaterAccess?.allowed;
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

      const response = await fetch(
        `/integrations/social/${integration.identifier}?refresh=${integration.internalId}`
      ).catch((): null => null);
      // the plan does not allow it, that has its own dialog
      if (response?.status === 402) {
        return;
      }
      const { url, message } =
        (await response?.json().catch((): null => null)) || ({} as any);
      if (url) {
        window.location.href = url;
        return;
      }

      // a dialog, it stays until it is read: nothing goes out until it is fixed
      const channel = {
        channel: integration.name,
        platform: platformName(integration.identifier),
        interpolation: { escapeValue: false },
      };
      // the platform is not set up on the server, an error of the server itself
      // explains nothing
      const notSetUp =
        (response?.ok || response?.status === 400) &&
        typeof message === 'string';
      const canFix = notSetUp && isInstanceAdmin;
      const openSetupCheck = await decision.open({
        title: t(
          'could_not_reconnect',
          'Could not reconnect {{channel}}',
          channel
        ),
        description: notSetUp
          ? message
          : t(
              'platform_did_not_answer',
              '{{platform}} did not answer. Try again in a few minutes. Until then, posts to {{channel}} do not go out.',
              channel
            ),
        onlyApprove: !canFix,
        approveLabel: canFix
          ? t('open_setup_check_button', 'Open setup check')
          : t('close', 'Close'),
        cancelLabel: t('close', 'Close'),
      });
      if (canFix && openSetupCheck) {
        router.push('/settings?tab=setup_check');
      }
    },
    [extensionConnect, modal, decision.open, router, t, isInstanceAdmin]
  );
};
