'use client';

import React, { FC, KeyboardEvent, useCallback, useRef, useState } from 'react';
import clsx from 'clsx';
import Link from 'next/link';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useLogSettings } from '@gitroom/frontend/components/logs/logs.hooks';
import { ActivityLog } from '@gitroom/frontend/components/logs/activity.log';
import { ErrorLog } from '@gitroom/frontend/components/logs/error.log';
import { NoAccess, focusRing } from '@gitroom/frontend/components/logs/logs.ui';

// mounted in Settings > Logs
export { LogRetentionSettings } from '@gitroom/frontend/components/logs/log.retention.settings';

export type LogsTab = 'activity' | 'errors';

export const LogsComponent: FC<{ initialTab?: LogsTab }> = ({
  initialTab = 'activity',
}) => {
  const t = useT();
  const [tab, setTab] = useState<LogsTab>(initialTab);
  const { data: settings, error } = useLogSettings();
  const tabsRef = useRef<HTMLDivElement>(null);

  const changeTab = useCallback((value: LogsTab) => {
    setTab(value);
    // keep the tab in the url, to share or reload it
    const url = new URL(window.location.href);
    url.searchParams.set('tab', value);
    window.history.replaceState(window.history.state, '', url.toString());
  }, []);

  const tabs: { value: LogsTab; label: string }[] = [
    { value: 'activity', label: t('logs_activity_log', 'Activity Log') },
    { value: 'errors', label: t('logs_error_logs', 'Error Logs') },
  ];

  // arrow keys move between the tabs
  const onTabsKey = useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') {
        return;
      }
      e.preventDefault();
      const next: LogsTab = tab === 'activity' ? 'errors' : 'activity';
      changeTab(next);
      tabsRef.current
        ?.querySelector<HTMLButtonElement>(`[data-tab="${next}"]`)
        ?.focus();
    },
    [tab, changeTab]
  );

  if (error?.status === 403) {
    return (
      <div className="bg-newBgColor flex-1 min-w-0 flex flex-col p-[24px] mobile:p-[16px]">
        <NoAccess />
      </div>
    );
  }

  const retention =
    tab === 'activity'
      ? settings?.activityRetentionDays
      : settings?.errorRetentionDays;

  return (
    <div className="bg-newBgColor flex-1 min-w-0 flex flex-col gap-[20px] p-[24px] mobile:p-[16px]">
      <div className="flex flex-wrap items-center justify-between gap-[12px]">
        <div
          ref={tabsRef}
          role="tablist"
          aria-label={t('logs', 'Logs')}
          onKeyDown={onTabsKey}
          className="inline-flex p-[3px] gap-[2px] rounded-[10px] bg-newBgLineColor mobile:w-full"
        >
          {tabs.map((option) => (
            <button
              key={option.value}
              data-tab={option.value}
              type="button"
              role="tab"
              id={`logs-tab-${option.value}`}
              aria-controls={`logs-panel-${option.value}`}
              aria-selected={tab === option.value}
              tabIndex={tab === option.value ? 0 : -1}
              onClick={() => changeTab(option.value)}
              className={clsx(
                'h-[32px] px-[14px] rounded-[8px] text-[13px] font-[500] whitespace-nowrap transition-colors mobile:flex-1',
                focusRing,
                tab === option.value
                  ? 'bg-newBgColorInner text-newTextColor shadow-[0_1px_2px_rgba(16,24,40,0.08)]'
                  : 'text-textItemBlur hover:text-newTextColor'
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
        {!!retention && (
          <div className="text-[13px] text-textItemBlur">
            {t('logs_kept_for', 'Kept for {{days}} days', { days: retention })}
            {' · '}
            <Link
              href="/settings?tab=logs"
              className={clsx(
                'text-newTableTextFocused font-[500] hover:underline underline-offset-2 rounded-[4px]',
                focusRing
              )}
            >
              {t('logs_change', 'Change')}
            </Link>
          </div>
        )}
      </div>

      <div
        role="tabpanel"
        id={`logs-panel-${tab}`}
        aria-labelledby={`logs-tab-${tab}`}
        className="flex flex-col min-w-0"
      >
        {tab === 'activity' ? <ActivityLog /> : <ErrorLog />}
      </div>
    </div>
  );
};
