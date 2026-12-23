'use client';

import React, { FC, useCallback, useEffect, useState } from 'react';
import clsx from 'clsx';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { Button } from '@gitroom/react/form/button';
import { Input } from '@gitroom/react/form/input';
import { deleteDialog } from '@gitroom/react/helpers/delete.dialog';
import {
  SettingsHeader,
  SettingsRow,
  SettingsSection,
} from '@gitroom/frontend/components/settings/settings.ui';
import {
  useCreativeAction,
  useCreativesSettings,
} from '@gitroom/frontend/components/creatives/use.creatives';

const PRESETS = [30, 60, 90, 180, 365];
const MAX_DAYS = 3650;

// How long the images and videos of the creatives are kept (Settings > Creatives)
export const CreativesSettings: FC = () => {
  const t = useT();
  const save = useCreativeAction();
  const toaster = useToaster();
  const { data } = useCreativesSettings();
  const [days, setDays] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (data) {
      setDays(String(data.retentionDays));
    }
  }, [data]);

  const value = Number(days);
  const valid =
    days !== '' && Number.isInteger(value) && value >= 0 && value <= MAX_DAYS;
  const changed = !!data && value !== data.retentionDays;

  const submit = useCallback(async () => {
    if (!valid || !changed) {
      return;
    }
    // a shorter period deletes files right after it is saved
    if (
      value &&
      (!data!.retentionDays || value < data!.retentionDays) &&
      !(await deleteDialog(
        t(
          'retention_shorter_confirm',
          'Images and videos of creatives nobody changed for {{days}} days are deleted within the hour. This cannot be undone.',
          { days: value }
        ),
        t('save', 'Save')
      ))
    ) {
      return;
    }
    setSaving(true);
    const saved = await save('PUT', '/settings', { retentionDays: value });
    setSaving(false);
    if (saved) {
      toaster.show(t('saved', 'Saved'));
    }
  }, [valid, changed, value, data, save, toaster, t]);

  return (
    <div className="flex flex-col gap-[16px]">
      <SettingsHeader
        title={t('creatives', 'Creatives')}
        description={t(
          'creatives_settings_description',
          'Old images, videos and PDFs are deleted by themselves, so they do not fill up the server.'
        )}
      />
      <SettingsSection title={t('creative_files', 'Images and videos')}>
        <SettingsRow
          htmlFor="creatives-retention"
          label={t('delete_files_after', 'Delete after')}
          description={t(
            'delete_files_after_hint',
            'Counted from the last change or comment. Captions, notes and history stay. Files of a post that still has to go out are never deleted, and published posts stay online.'
          )}
        >
          <div className="flex flex-col gap-[8px] items-end mobile:items-stretch mobile:w-full">
            <div className="flex items-center gap-[8px]">
              <div className="w-[104px]">
                <Input
                  id="creatives-retention"
                  type="number"
                  name="retentionDays"
                  label=""
                  disableForm={true}
                  removeError={true}
                  min={0}
                  max={MAX_DAYS}
                  value={days}
                  onChange={(e) => setDays(e.target.value)}
                  // the settings are a form, Enter saves this instead
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      submit();
                    }
                  }}
                />
              </div>
              <span className="text-[14px] text-textItemBlur">
                {t('logs_days', 'days')}
              </span>
            </div>
            <div className="flex flex-wrap gap-[4px]">
              {[...PRESETS, 0].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  aria-pressed={days === String(preset)}
                  onClick={() => setDays(String(preset))}
                  className={clsx(
                    'h-[28px] px-[10px] rounded-full text-[12px] font-[500] border transition-colors',
                    days === String(preset)
                      ? 'bg-boxFocused text-textItemFocused border-transparent'
                      : 'border-newTableBorder text-textItemBlur hover:text-newTextColor hover:bg-boxHover'
                  )}
                >
                  {preset || t('keep_forever', 'Keep forever')}
                </button>
              ))}
            </div>
          </div>
        </SettingsRow>
        <div className="flex items-center justify-end gap-[12px] py-[14px]">
          {!valid && days !== '' && (
            <div
              role="alert"
              className="text-[13px] text-red-600 dark:text-red-400 me-auto"
            >
              {t(
                'retention_range',
                'Choose a number of days up to {{max}}, or 0 to keep them forever',
                { max: MAX_DAYS }
              )}
            </div>
          )}
          <Button
            onClick={submit}
            loading={saving}
            disabled={!valid || !changed}
          >
            {t('save', 'Save')}
          </Button>
        </div>
      </SettingsSection>
    </div>
  );
};
