'use client';

import React from 'react';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import dynamic from 'next/dynamic';
import ProfileComponent from '@gitroom/frontend/components/settings/profile.component';
import AuthenticationComponent from '@gitroom/frontend/components/settings/authentication.component';
import EmailNotificationsComponent from '@gitroom/frontend/components/settings/email-notifications.component';
import ShortlinkPreferenceComponent from '@gitroom/frontend/components/settings/shortlink-preference.component';
import DeleteAccountComponent from '@gitroom/frontend/components/settings/delete-account.component';
import { SettingsHeader } from '@gitroom/frontend/components/settings/settings.ui';
import { useUser } from '@gitroom/frontend/components/layout/user.context';

const MetricComponent = dynamic(
  () => import('@gitroom/frontend/components/settings/metric.component'),
  {
    ssr: false,
  }
);

export const GlobalSettings = () => {
  const t = useT();
  const user = useUser();
  return (
    <div className="flex flex-col gap-[16px]">
      <SettingsHeader
        title={t('general', 'General')}
        description={
          user?.creativeOnly
            ? t(
                'general_settings_creative_description',
                'How you sign in, how times are shown and which emails you get.'
              )
            : t(
                'general_settings_description',
                'How you sign in, how dates and times are shown, which emails you get and how links in your posts are handled.'
              )
        }
      />
      <ProfileComponent />
      <AuthenticationComponent />
      <MetricComponent />
      <EmailNotificationsComponent />
      {!user?.creativeOnly && (
        <>
          <ShortlinkPreferenceComponent />
          <DeleteAccountComponent />
        </>
      )}
    </div>
  );
};
