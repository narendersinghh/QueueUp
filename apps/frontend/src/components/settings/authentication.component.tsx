'use client';

import React from 'react';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import {
  SettingsRow,
  SettingsSection,
} from '@gitroom/frontend/components/settings/settings.ui';

const AuthenticationComponent = () => {
  const t = useT();
  const user = useUser();

  const methods: Record<
    string,
    { label: string; showEmail: boolean; showId?: boolean }
  > = {
    LOCAL: {
      label: t('auth_method_local', 'Email and password'),
      showEmail: true,
    },
    GITHUB: { label: t('auth_method_github', 'GitHub'), showEmail: true },
    GOOGLE: { label: t('auth_method_google', 'Google'), showEmail: true },
    APPLE: { label: t('auth_method_apple', 'Apple'), showEmail: true },
    FARCASTER: {
      label: t('auth_method_farcaster', 'Farcaster'),
      showEmail: false,
      showId: true,
    },
    WALLET: {
      label: t('auth_method_wallet', 'Wallet'),
      showEmail: false,
      showId: true,
    },
    GENERIC: {
      label: t('auth_method_generic', 'Single sign-on'),
      showEmail: false,
      showId: true,
    },
  };

  const method = user?.providerName && methods[user.providerName];

  if (!method) {
    return null;
  }

  return (
    <SettingsSection title={t('authentication', 'Authentication')}>
      <SettingsRow
        label={t('sign_in_method', 'Sign-in method')}
        description={method.label}
      >
        {method.showEmail && (
          <div className="text-[14px] text-textItemBlur truncate max-w-[320px]">
            {user.email}
          </div>
        )}
        {method.showId && (
          <div className="text-[14px] text-textItemBlur truncate max-w-[320px]">
            {t('user_id', 'User ID')}: {user.id}
          </div>
        )}
      </SettingsRow>
    </SettingsSection>
  );
};

export default AuthenticationComponent;
