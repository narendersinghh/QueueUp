'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import useSWR from 'swr';
import { Select } from '@gitroom/react/form/select';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useSettingsRequest } from '@gitroom/frontend/components/settings/use.settings.request';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import {
  SettingsRow,
  SettingsSection,
} from '@gitroom/frontend/components/settings/settings.ui';

type ShortLinkPreference = 'ASK' | 'YES' | 'NO';

interface ShortlinkPreferenceResponse {
  shortlink: ShortLinkPreference;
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

      mutate({ shortlink: newValue });
      toaster.show(t('settings_updated', 'Settings updated'), 'success');
    },
    [data, mutate, toaster, t]
  );

  if (isLoading) {
    return (
      <SettingsSection title={t('shortlink_settings', 'Shortlink Settings')}>
        <div className="py-[16px] flex items-center justify-between gap-[24px]" aria-busy="true">
          <div className="flex flex-col gap-[6px] flex-1">
            <div className="h-[12px] w-[30%] rounded-[6px] bg-newBgLineColor animate-pulse" />
            <div className="h-[10px] w-[55%] rounded-[6px] bg-newBgLineColor animate-pulse" />
          </div>
          <div className="w-[220px] h-[40px] rounded-[10px] bg-newBgLineColor animate-pulse" />
        </div>
      </SettingsSection>
    );
  }

  return (
    <SettingsSection title={t('shortlink_settings', 'Shortlink Settings')}>
      <SettingsRow
        label={t('shortlink_preference', 'Shortlink Preference')}
        description={t(
          'shortlink_preference_description',
          'Control how URLs in your posts are handled. Shortlinks provide click statistics.'
        )}
        htmlFor="settings-shortlink"
      >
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
            <option value="ASK">
              {t('shortlink_ask', 'Ask every time')}
            </option>
            <option value="YES">
              {t('shortlink_yes', 'Always shortlink')}
            </option>
            <option value="NO">
              {t('shortlink_no', 'Never shortlink')}
            </option>
          </Select>
        </div>
      </SettingsRow>
    </SettingsSection>
  );
};

export default ShortlinkPreferenceComponent;

