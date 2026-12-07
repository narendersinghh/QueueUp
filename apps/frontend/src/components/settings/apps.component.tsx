'use client';

import { FC, useState } from 'react';
import clsx from 'clsx';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { DeveloperComponent } from '@gitroom/frontend/components/developer/developer.component';
import { ApprovedAppsComponent } from '@gitroom/frontend/components/approved-apps/approved-apps.component';
import { SettingsHeader } from '@gitroom/frontend/components/settings/settings.ui';

export const AppsComponent: FC<{ canManageApps: boolean }> = ({
  canManageApps,
}) => {
  const t = useT();
  const [subTab, setSubTab] = useState<'apps' | 'approved_apps'>('apps');
  const current = canManageApps ? subTab : 'approved_apps';

  return (
    <div className="flex flex-col gap-[16px]">
      <SettingsHeader
        title={t('apps', 'Apps')}
        description={t(
          'apps_settings_description',
          'Build an OAuth app so other QueueUp users can connect your product, and review the apps you have authorized.'
        )}
      />
      {canManageApps && (
        <div
          role="tablist"
          className="inline-flex self-start p-[3px] gap-[2px] rounded-[10px] bg-newBgLineColor"
        >
          {(['apps', 'approved_apps'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={current === tab}
              className={clsx(
                'cursor-pointer h-[30px] px-[12px] text-[13px] font-[500] rounded-[8px] transition-colors',
                current === tab
                  ? 'bg-newBgColorInner text-newTextColor shadow-sm'
                  : 'text-textItemBlur hover:text-newTextColor'
              )}
              onClick={() => setSubTab(tab)}
            >
              {tab === 'apps'
                ? t('apps', 'Apps')
                : t('approved_apps', 'Approved Apps')}
            </button>
          ))}
        </div>
      )}
      {current === 'apps' && <DeveloperComponent />}
      {current === 'approved_apps' && <ApprovedAppsComponent />}
    </div>
  );
};
