'use client';

import { Select } from '@gitroom/react/form/select';
import React, { useCallback, useState } from 'react';
import { isUSCitizen } from '@gitroom/frontend/components/launches/helpers/isuscitizen.utils';
import timezones from 'timezones-list';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import {
  browserTimezone,
  isTimezone,
} from '@gitroom/frontend/components/layout/set.timezone';
import {
  SettingsRow,
  SettingsSection,
} from '@gitroom/frontend/components/settings/settings.ui';
const dateMetrics = [
  { label: 'AM:PM', value: 'US' },
  { label: '24 hours', value: 'GLOBAL' },
];

// the list has names that aren't IANA timezones (Europe/Zaporizhzhia)
const timezoneOptions = timezones.filter((zone) => isTimezone(zone.tzCode));

const MetricComponent = () => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const user = useUser();
  const [currentMetric, setCurrentMetric] = useState(isUSCitizen());
  const [timezone, setTimezone] = useState(user?.timezoneName || '');
  const changeMetric = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const value = event.target.value;
    setCurrentMetric(value === 'US');
    localStorage.setItem('isUS', value);
  };

  const changeTimezone = useCallback(
    async (event: React.ChangeEvent<HTMLSelectElement>) => {
      const value = event.target.value;
      setTimezone(value);
      const response = await fetch('/user/timezone', {
        method: 'POST',
        body: JSON.stringify({ timezoneName: value || null }),
      });

      if (response.status !== 200 && response.status !== 201) {
        setTimezone(user?.timezoneName || '');
        toaster.show(
          t('could_not_save_timezone', 'Could not save the timezone'),
          'warning'
        );
        return;
      }

      // everything on screen was rendered in the previous timezone
      window.location.reload();
    },
    []
  );
  return (
    <SettingsSection title={t('date_and_time', 'Date & time')}>
      <SettingsRow
        label={t('date_metrics', 'Date format')}
        description={t(
          'date_metrics_description',
          'Show times in the 12-hour (AM/PM) or 24-hour clock.'
        )}
        htmlFor="settings-metric"
      >
        <div className="w-[280px] mobile:w-full">
          <Select
            id="settings-metric"
            name="metric"
            disableForm={true}
            hideErrors={true}
            label=""
            className="w-full"
            onChange={changeMetric}
            value={currentMetric ? 'US' : 'GLOBAL'}
          >
            {dateMetrics.map((metric) => (
              <option key={metric.value} value={metric.value}>
                {metric.label}
              </option>
            ))}
          </Select>
        </div>
      </SettingsRow>
      {/* designers and content creators can't save it, they don't schedule */}
      {!user?.creativeOnly && (
      <SettingsRow
        label={t('timezone', 'Timezone')}
        description={t(
          'timezone_description',
          'Posts are scheduled and shown in this timezone.'
        )}
        htmlFor="settings-timezone"
      >
        <div className="w-[280px] mobile:w-full">
      <Select
        id="settings-timezone"
        name="timezone"
        disableForm={true}
        hideErrors={true}
        label=""
        className="w-full"
        onChange={changeTimezone}
        value={timezone}
      >
        <option value="">
          {t('automatic_timezone', 'Automatic ({{timezone}})', {
            timezone: browserTimezone(),
            interpolation: { escapeValue: false },
          })}
        </option>
        {timezoneOptions.map((zone) => (
          <option key={zone.tzCode} value={zone.tzCode}>
            {zone.label}
          </option>
        ))}
      </Select>
        </div>
      </SettingsRow>
      )}
    </SettingsSection>
  );
};

export default MetricComponent;
