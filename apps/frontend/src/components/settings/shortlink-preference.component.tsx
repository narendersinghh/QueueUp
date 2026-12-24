'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import useSWR from 'swr';
import { Select } from '@gitroom/react/form/select';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useSettingsRequest } from '@gitroom/frontend/components/settings/use.settings.request';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import {
  SettingsHeader,
  SettingsRow,
  SettingsSection,
} from '@gitroom/frontend/components/settings/settings.ui';

type ShortLinkPreference = 'ASK' | 'YES' | 'NO';

interface ShortlinkPreferenceResponse {
  shortlink: ShortLinkPreference;
  // false: the server has no short link service
  available?: boolean;
}

export const useShortlinkPreference = () => {
  const fetch = useFetch();

  const load = useCallback(async () => {
    return (await fetch('/settings/shortlink')).json();
  }, []);

  return useSWR<ShortlinkPreferenceResponse>('shortlink-preference', load, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    revalidateOnMount: true,
    refreshWhenHidden: false,
    refreshWhenOffline: false,
  });
};

const ShortlinkPreferenceComponent = () => {
  const t = useT();
  const request = useSettingsRequest();
  const toaster = useToaster();
  const user = useUser();
  // the server refuses it from everybody else
  const canChange = !!user?.role && user.role !== 'USER';
  const { data, isLoading, mutate } = useShortlinkPreference();

  const [localValue, setLocalValue] = useState<ShortLinkPreference>('ASK');

  // Sync local state with fetched data
  useEffect(() => {
    if (data?.shortlink) {
      setLocalValue(data.shortlink);
    }
  }, [data]);

  const handleChange = useCallback(
    async (event: React.ChangeEvent<HTMLSelectElement>) => {
      const newValue = event.target.value as ShortLinkPreference;

      // Update local state immediately
      setLocalValue(newValue);

      const saved = await request(
        '/settings/shortlink',
        {
          method: 'POST',
          body: JSON.stringify({ shortlink: newValue }),
        },
        t('could_not_save', 'It could not be saved, try again')
      );
      if (!saved) {
        setLocalValue(data?.shortlink || 'ASK');
        return;
      }

      mutate({ ...data, shortlink: newValue });
      toaster.show(t('settings_updated', 'Settings updated'), 'success');
    },
    [data, mutate, toaster, t]
  );

  const choices = {
    ASK: t('shortlink_ask', 'Ask every time'),
    YES: t('shorten_always', 'Always'),
    NO: t('shorten_never', 'Never'),
  };

  const header = (
    <SettingsHeader
      title={t('short_links', 'Short links')}
      help={{ guide: 'post-tools', topic: 'short-links' }}
      description={t(
        'short_links_description',
        'QueueUp can replace the long links in your posts with short ones. A short link takes less space and counts how many people clicked it.'
      )}
    />
  );

  if (isLoading) {
    return (
      <div className="flex flex-col gap-[16px]">
        {header}
        <SettingsSection>
          <div
            className="py-[16px] flex items-center justify-between gap-[24px]"
            aria-busy="true"
          >
            <div className="flex flex-col gap-[6px] flex-1">
              <div className="h-[12px] w-[30%] rounded-[6px] bg-newBgLineColor animate-pulse" />
              <div className="h-[10px] w-[55%] rounded-[6px] bg-newBgLineColor animate-pulse" />
            </div>
            <div className="w-[220px] h-[40px] rounded-[10px] bg-newBgLineColor animate-pulse" />
          </div>
        </SettingsSection>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-[16px]">
      {header}
      {data?.available === false && (
        <div className="rounded-[10px] border border-amber-500/30 bg-amber-500/10 px-[14px] py-[10px] text-[13px] leading-[19px] text-amber-700 dark:text-amber-400">
          {t(
            'short_links_not_set_up',
            'No short link service is set up on this server, so links stay as they are. Ask the person who manages this server.'
          )}
        </div>
      )}
      <SettingsSection>
        <SettingsRow
          label={t('shorten_links_in_posts', 'Shorten the links in posts')}
          description={
            canChange
              ? t(
                  'shorten_links_in_posts_description',
                  'For every post of this workspace.'
                )
              : t(
                  'shorten_links_admins_only',
                  'For every post of this workspace. Only admins can change this. Ask an admin of this workspace.'
                )
          }
          htmlFor={canChange ? 'settings-shortlink' : undefined}
        >
          {!canChange ? (
            <div className="text-[14px] font-[500] text-newTextColor">
              {choices[localValue]}
            </div>
          ) : (
            <div className="w-[280px] mobile:w-full">
              <Select
                id="settings-shortlink"
                className="w-full"
                name="shortlink"
                label=""
                disableForm={true}
                hideErrors={true}
                value={localValue}
                onChange={handleChange}
              >
                <option value="ASK">{choices.ASK}</option>
                <option value="YES">{choices.YES}</option>
                <option value="NO">{choices.NO}</option>
              </Select>
            </div>
          )}
        </SettingsRow>
      </SettingsSection>
    </div>
  );
};

export default ShortlinkPreferenceComponent;
