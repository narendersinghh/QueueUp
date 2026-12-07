'use client';

import React, { FC, useCallback, useEffect, useState } from 'react';
import clsx from 'clsx';
import Link from 'next/link';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useToaster } from '@gitroom/react/toaster/toaster';
import {
  LOG_RETENTION_MAX,
  LOG_RETENTION_MIN,
  LOG_RETENTION_PRESETS,
  LogSettings,
  useLogSettings,
} from '@gitroom/frontend/components/logs/logs.hooks';
import {
  NoAccess,
  Skeleton,
  focusRing,
  inputClass,
  primaryButton,
} from '@gitroom/frontend/components/logs/logs.ui';
import {
  SettingsHeader,
  SettingsSection,
} from '@gitroom/frontend/components/settings/settings.ui';

const isValid = (value: number) =>
  Number.isInteger(value) &&
  value >= LOG_RETENTION_MIN &&
  value <= LOG_RETENTION_MAX;

// How long the activity and the error logs are kept (Settings > Logs)
export const LogRetentionSettings: FC = () => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const { data, error, isLoading, mutate } = useLogSettings();
  const [values, setValues] = useState({ activity: '', errors: '' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (data) {
      setValues({
        activity: String(data.activityRetentionDays),
        errors: String(data.errorRetentionDays),
      });
    }
  }, [data]);

  const activity = Number(values.activity);
  const errors = Number(values.errors);
  const valid = isValid(activity) && isValid(errors);
  const changed =
    !!data &&
    (activity !== data.activityRetentionDays ||
      errors !== data.errorRetentionDays);

  const save = useCallback(async () => {
    if (!valid || !changed) {
      return;
    }
    setSaving(true);
    const res = await fetch('/logs/settings', {
      method: 'PUT',
      body: JSON.stringify({
        activityRetentionDays: activity,
        errorRetentionDays: errors,
      }),
    });
    setSaving(false);
    if (!res.ok) {
      toaster.show(
        t('logs_retention_failed', 'Could not save the log retention'),
        'warning'
      );
      return;
    }
    mutate((await res.json()) as LogSettings, { revalidate: false });
    toaster.show(t('logs_retention_saved', 'Log retention saved'), 'success');
  }, [valid, changed, activity, errors, mutate, toaster, t]);

  if (error?.status === 403) {
    return <NoAccess />;
  }

  return (
    <div className="flex flex-col gap-[16px]">
      <SettingsHeader
        title={t('logs_retention', 'Logs & retention')}
        description={
          <>
        {t(
          'logs_retention_description',
          'Choose how long the activity log and the error log are kept. Older entries are removed every day.'
        )}{' '}
        <Link
          href="/logs"
          className={clsx(
            'text-newTableTextFocused hover:underline underline-offset-2 rounded-[4px]',
            focusRing
          )}
        >
          {t('logs_open_logs', 'Open the logs')}
        </Link>
          </>
        }
      />
      <SettingsSection
        title={t('logs_retention_title', 'Retention')}
      >
        {isLoading || !data ? (
          <div className="flex flex-col gap-[16px] py-[16px]">
            <Skeleton className="h-[40px] w-full" />
            <Skeleton className="h-[40px] w-full" />
          </div>
        ) : (
          <>
            <RetentionField
              id="activity-retention"
              title={t('logs_activity_log', 'Activity Log')}
              description={t(
                'logs_activity_retention_description',
                'What people did: sign-ins, posts, channels, team and settings changes.'
              )}
              value={values.activity}
              onChange={(activity) => setValues((p) => ({ ...p, activity }))}
              onEnter={save}
            />
            <RetentionField
              id="error-retention"
              title={t('logs_error_logs', 'Error Logs')}
              description={t(
                'logs_error_retention_description',
                'Errors from the app, the API, the workers and the channels.'
              )}
              value={values.errors}
              onChange={(errors) => setValues((p) => ({ ...p, errors }))}
              onEnter={save}
            />
            <div className="flex items-center justify-end gap-[12px] py-[14px] mobile:flex-col-reverse mobile:items-stretch">
              {!valid && (
                <div
                  className="text-[13px] text-red-600 dark:text-red-400 me-auto"
                  role="alert"
                >
                  {t(
                    'logs_retention_range',
                    'Pick a number of days between {{min}} and {{max}}',
                    { min: LOG_RETENTION_MIN, max: LOG_RETENTION_MAX }
                  )}
                </div>
              )}
              <button
                type="button"
                className={primaryButton}
                disabled={!valid || !changed || saving}
                onClick={save}
              >
                {t('save', 'Save')}
              </button>
            </div>
          </>
        )}
      </SettingsSection>
    </div>
  );
};

const RetentionField: FC<{
  id: string;
  title: string;
  description: string;
  value: string;
  onChange: (value: string) => void;
  onEnter: () => void;
}> = ({ id, title, description, value, onChange, onEnter }) => {
  const t = useT();
  return (
    <div className="flex mobile:flex-col items-start mobile:items-stretch justify-between gap-[16px] py-[16px] border-b border-newTableBorder">
      <div className="flex flex-col gap-[2px] flex-1">
        <label
          htmlFor={id}
          className="text-[14px] leading-[20px] font-[500] text-newTextColor"
        >
          {title}
        </label>
        <div className="text-[13px] leading-[18px] text-textItemBlur">
          {description}
        </div>
      </div>
      <div className="flex flex-col gap-[8px] items-end mobile:items-stretch">
        <div className="flex items-center gap-[8px]">
          <input
            id={id}
            type="number"
            inputMode="numeric"
            min={LOG_RETENTION_MIN}
            max={LOG_RETENTION_MAX}
            step={1}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            // the settings are a form, Enter saves this instead of submitting it
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                onEnter();
              }
            }}
            className={clsx(inputClass, 'w-[96px] mobile:flex-1')}
          />
          <span className="text-[14px] text-textItemBlur">
            {t('logs_days', 'days')}
          </span>
        </div>
        <div
          className="flex flex-wrap gap-[4px]"
          role="group"
          aria-label={t('logs_presets', 'Presets')}
        >
          {LOG_RETENTION_PRESETS.map((days) => (
            <button
              key={days}
              type="button"
              aria-pressed={value === String(days)}
              onClick={() => onChange(String(days))}
              className={clsx(
                'h-[26px] px-[10px] rounded-full text-[12px] font-[500] border transition-colors',
                focusRing,
                value === String(days)
                  ? 'bg-boxFocused text-textItemFocused border-transparent'
                  : 'border-newTableBorder text-textItemBlur hover:text-newTextColor hover:bg-boxHover'
              )}
            >
              {days}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
