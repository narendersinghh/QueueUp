'use client';

import { FC, Fragment, useCallback } from 'react';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import useSWR from 'swr';
import { Button } from '@gitroom/react/form/button';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { deleteDialog } from '@gitroom/react/helpers/delete.dialog';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { getTimezone } from '@gitroom/frontend/components/layout/set.timezone';
import clsx from 'clsx';
import { useSettingsRequest } from '@gitroom/frontend/components/settings/use.settings.request';
import {
  SettingsEmpty,
  SettingsIcon,
  SettingsItem,
  SettingsSection,
  dangerButton,
  smallButton,
} from '@gitroom/frontend/components/settings/settings.ui';

const useApprovedApps = () => {
  const fetch = useFetch();
  const load = useCallback(async () => {
    return (await fetch('/user/approved-apps')).json();
  }, []);
  return useSWR('approved-apps', load, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
  });
};

export const ApprovedAppsComponent: FC = () => {
  const request = useSettingsRequest();
  const toaster = useToaster();
  const t = useT();
  const { data: apps, mutate } = useApprovedApps();

  const revokeApp = useCallback(
    (app: any) => async () => {
      if (
        await deleteDialog(
          t(
            'are_you_sure_revoke_access',
            `Are you sure you want to revoke access for ${app.oauthApp?.name}?`,
            { name: app.oauthApp?.name, interpolation: { escapeValue: false } }
          )
        )
      ) {
        const revoked = await request(
          `/user/approved-apps/${app.id}`,
          { method: 'DELETE' },
          t('failed_to_revoke', 'Failed to revoke access')
        );
        if (revoked) {
          toaster.show(
            t('access_revoked', 'Access revoked successfully'),
            'success'
          );
        }
        mutate();
      }
    },
    []
  );

  if (apps === undefined) {
    return null;
  }

  return (
    <SettingsSection
      title={t('approved_apps', 'Approved Apps')}
      description={t(
        'apps_you_have_authorized',
        'Applications you have authorized to access your QueueUp account.'
      )}
    >
      {!apps?.length ? (
        <SettingsEmpty
          icon={<SettingsIcon name="apps" />}
          title={t('no_approved_apps', 'No approved apps yet.')}
        />
      ) : (
        apps.map((app: any) => (
          <SettingsItem
            key={app.id}
            leading={
              app.oauthApp?.picture?.path ? (
                <img
                  src={app.oauthApp.picture.path}
                  alt={app.oauthApp.name}
                  className="w-[36px] h-[36px] rounded-[10px] object-cover"
                />
              ) : (
                <div className="w-[36px] h-[36px] rounded-[10px] bg-newBgLineColor flex items-center justify-center text-textItemBlur font-[600]">
                  {app.oauthApp?.name?.[0]?.toUpperCase() || '?'}
                </div>
              )
            }
            title={app.oauthApp?.name}
            description={
              <>
                {app.oauthApp?.description && (
                  <div>{app.oauthApp.description}</div>
                )}
                <div>
                  {t('authorized_on', 'Authorized on')}{' '}
                  {new Date(app.createdAt).toLocaleDateString(undefined, {
                    timeZone: getTimezone(),
                  })}
                </div>
              </>
            }
            actions={
              <Button
                secondary={true}
                className={clsx(smallButton, dangerButton)}
                onClick={revokeApp(app)}
              >
                {t('revoke', 'Revoke')}
              </Button>
            }
          />
        ))
      )}
    </SettingsSection>
  );
};
