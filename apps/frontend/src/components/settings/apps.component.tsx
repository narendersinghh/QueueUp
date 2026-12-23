'use client';

import { FC } from 'react';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { ApprovedAppsComponent } from '@gitroom/frontend/components/approved-apps/approved-apps.component';
import { SettingsHeader } from '@gitroom/frontend/components/settings/settings.ui';

export const ConnectedApps: FC = () => {
  const t = useT();
  return (
    <div className="flex flex-col gap-[16px]">
      <SettingsHeader
        title={t('connected_apps', 'Connected apps')}
        description={t(
          'connected_apps_description',
          'Other apps that you allowed to use QueueUp in your name, for example an AI assistant. Remove one here and it loses access at once.'
        )}
      />
      <ApprovedAppsComponent />
    </div>
  );
};
