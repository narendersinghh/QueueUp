'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import useSWR from 'swr';
import { Slider } from '@gitroom/react/form/slider';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useSettingsRequest } from '@gitroom/frontend/components/settings/use.settings.request';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import {
  SettingsRow,
  SettingsSection,
} from '@gitroom/frontend/components/settings/settings.ui';

interface EmailNotifications {
  sendSuccessEmails: boolean;
  sendFailureEmails: boolean;
  sendStreakEmails: boolean;
}

export const useEmailNotifications = () => {
  const fetch = useFetch();

  const load = useCallback(async () => {
    return (await fetch('/user/email-notifications')).json();
  }, []);

  return useSWR<EmailNotifications>('email-notifications', load, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    revalidateOnMount: true,
    refreshWhenHidden: false,
    refreshWhenOffline: false,
  });
};

const EmailNotificationsComponent = () => {
  const t = useT();
  const user = useUser();
  const request = useSettingsRequest();
  const toaster = useToaster();
  const { data, isLoading, mutate } = useEmailNotifications();

  const [localSettings, setLocalSettings] = useState<EmailNotifications>({
    sendSuccessEmails: true,
    sendFailureEmails: true,
    sendStreakEmails: true,
  });

  // Keep a ref to always have the latest state
  const settingsRef = useRef(localSettings);
  settingsRef.current = localSettings;

  // Sync local state with fetched data
  useEffect(() => {
    if (data) {
      setLocalSettings(data);
    }
  }, [data]);

  const updateSetting = useCallback(
    async (key: keyof EmailNotifications, value: boolean) => {
      // Use ref to get the latest state
      const currentSettings = settingsRef.current;
      const newData = {
        ...currentSettings,
        [key]: value,
      };

      // Update local state immediately
      setLocalSettings(newData);

      const saved = await request(
        '/user/email-notifications',
        {
          method: 'POST',
          body: JSON.stringify(newData),
        },
        t('could_not_save', 'It could not be saved, try again')
      );
      if (!saved) {
        setLocalSettings({ ...settingsRef.current, [key]: !value });
        return;
      }
      mutate(settingsRef.current, false);

      toaster.show(t('settings_updated', 'Settings updated'), 'success');
    },
    []
  );

  const handleSuccessEmailsChange = useCallback(
    (value: 'on' | 'off') => {
      updateSetting('sendSuccessEmails', value === 'on');
    },
    [updateSetting]
  );

  const handleFailureEmailsChange = useCallback(
    (value: 'on' | 'off') => {
      updateSetting('sendFailureEmails', value === 'on');
    },
    [updateSetting]
  );

  const handleStreakEmailsChange = useCallback(
    (value: 'on' | 'off') => {
      updateSetting('sendStreakEmails', value === 'on');
    },
    [updateSetting]
  );

  if (isLoading) {
    return (
      <SettingsSection title={t('email_notifications', 'Email Notifications')}>
        <div className="py-[16px] flex flex-col gap-[14px]" aria-busy="true">
          {[0, 1, 2].map((p) => (
            <div key={p} className="flex items-center justify-between gap-[24px]">
              <div className="flex flex-col gap-[6px] flex-1">
                <div className="h-[12px] w-[30%] rounded-[6px] bg-newBgLineColor animate-pulse" />
                <div className="h-[10px] w-[55%] rounded-[6px] bg-newBgLineColor animate-pulse" />
              </div>
              <div className="w-[36px] h-[20px] rounded-full bg-newBgLineColor animate-pulse" />
            </div>
          ))}
        </div>
      </SettingsSection>
    );
  }

  // designers and content creators only get emails about creatives, which are
  // sent with the same setting as the published posts
  if (user?.creativeOnly) {
    return (
      <SettingsSection title={t('email_notifications', 'Email Notifications')}>
        <SettingsRow
          inline={true}
          label={t('creative_emails', 'Emails about creatives')}
          description={t(
            'creative_emails_description',
            'New requests for you, changes to make, approvals and due dates'
          )}
        >
          <Slider
            label={t('creative_emails', 'Emails about creatives')}
            value={localSettings.sendSuccessEmails ? 'on' : 'off'}
            onChange={handleSuccessEmailsChange}
            fill={true}
          />
        </SettingsRow>
      </SettingsSection>
    );
  }

  return (
    <SettingsSection
      title={t('email_notifications', 'Email Notifications')}
      description={t(
        'email_notifications_description',
        'Choose which emails QueueUp sends you about your posts.'
      )}
    >
      <SettingsRow
        inline={true}
        label={t('success_emails', 'Success Emails')}
        description={t(
          'success_emails_creatives_description',
          'When a post is published, and when something happens to a creative'
        )}
      >
        <Slider
          label={t('success_emails', 'Success Emails')}
          value={localSettings.sendSuccessEmails ? 'on' : 'off'}
          onChange={handleSuccessEmailsChange}
          fill={true}
        />
      </SettingsRow>
      <SettingsRow
        inline={true}
        label={t('failure_emails', 'Failure Emails')}
        description={t(
          'failure_emails_description',
          'Receive email notifications when posts fail to publish'
        )}
      >
        <Slider
          label={t('failure_emails', 'Failure Emails')}
          value={localSettings.sendFailureEmails ? 'on' : 'off'}
          onChange={handleFailureEmailsChange}
          fill={true}
        />
      </SettingsRow>
      <SettingsRow
        inline={true}
        label={t('streak_emails', 'Streak Reminder Emails')}
        description={t(
          'streak_emails_description',
          'Receive email reminders when your posting streak is about to end'
        )}
      >
        <Slider
          label={t('streak_emails', 'Streak Reminder Emails')}
          value={localSettings.sendStreakEmails ? 'on' : 'off'}
          onChange={handleStreakEmailsChange}
          fill={true}
        />
      </SettingsRow>
    </SettingsSection>
  );
};

export default EmailNotificationsComponent;

