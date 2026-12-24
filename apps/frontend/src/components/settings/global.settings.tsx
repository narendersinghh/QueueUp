'use client';

import React from 'react';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import dynamic from 'next/dynamic';
import ProfileComponent from '@gitroom/frontend/components/settings/profile.component';
import AuthenticationComponent from '@gitroom/frontend/components/settings/authentication.component';
import EmailNotificationsComponent from '@gitroom/frontend/components/settings/email-notifications.component';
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
        title={t('my_account', 'My account')}
        help={{ guide: 'settings' }}
        description={t(
          'my_account_description',
          'Your name and picture, how you sign in, how dates and times are shown and which emails you get. This is only about you, not about your team.'
        )}
      />
      <ProfileComponent />
      <AuthenticationComponent />
      <MetricComponent />
      <EmailNotificationsComponent />
      {!user?.creativeOnly && <DeleteAccountComponent />}
    </div>
  );
};
