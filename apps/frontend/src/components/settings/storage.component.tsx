'use client';

import { FC } from 'react';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { CreativesSettings } from '@gitroom/frontend/components/creatives/creatives.settings';
import { LogRetentionSettings } from '@gitroom/frontend/components/logs/log.retention.settings';
import {
  SettingsHeader,
  SettingsRow,
  SettingsSection,
} from '@gitroom/frontend/components/settings/settings.ui';

// Everything that is deleted by itself, and after how long
export const StorageSettings: FC = () => {
  const t = useT();
  const user = useUser();
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPERADMIN';
  return (
    <div className="flex flex-col gap-[16px]">
      <SettingsHeader
        title={t('storage_and_cleanup', 'Storage & clean-up')}
        help={{ guide: 'settings', topic: 'storage' }}
        description={t(
          'storage_and_cleanup_description',
          'QueueUp deletes old files and logs by itself, so the server does not fill up. Choose here how long they are kept.'
        )}
      />
      <CreativesSettings />
      <SettingsSection title={t('deleted_media', 'Files you delete in Media')}>
        <SettingsRow
          inline={true}
          label={t('removed_for_good', 'Removed for good')}
          description={t(
            'removed_for_good_description',
            'A file you delete in Media disappears from the library at once. The file itself is removed from the server 30 days later. If a post or a creative still uses it, it stays.'
          )}
        >
          <span className="text-[14px] font-[500] text-newTextColor whitespace-nowrap">
            {t('after_30_days', 'After 30 days')}
          </span>
        </SettingsRow>
      </SettingsSection>
      {isAdmin && <LogRetentionSettings />}
    </div>
  );
};
