'use client';

import React, { FC } from 'react';
import clsx from 'clsx';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useThemeMode } from '@gitroom/frontend/components/layout/mode.component';
import { THEME_MODES, ThemeMode } from '@gitroom/frontend/components/layout/theme.mode';
import {
  SettingsHeader,
  SettingsSection,
} from '@gitroom/frontend/components/settings/settings.ui';

// Small picture of the app in each theme: side rail, panel, content cards
const Preview: FC<{ mode: ThemeMode }> = ({ mode }) => {
  // the colours of each theme (colors.scss), drawn small
  const rail =
    mode === 'light'
      ? 'bg-[#ffffff] border-[#e3e6ed]'
      : mode === 'mix'
      ? 'bg-[#171b2e] border-[#252a40]'
      : 'bg-[#181b25] border-[#262b3a]';
  const page =
    mode === 'dark' ? 'bg-[#12141c]' : mode === 'mix' ? 'bg-[#e9ebf0]' : 'bg-[#f4f5f8]';
  const card =
    mode === 'dark' ? 'bg-[#181b25]' : mode === 'mix' ? 'bg-[#f7f8fa]' : 'bg-[#ffffff]';
  const line = mode === 'light' ? 'bg-[#e3e6ed]' : 'bg-[#343a4d]';
  const accent = mode === 'light' ? 'bg-[#101ec5]' : 'bg-[#f5d708]';
  return (
    <div className={clsx('flex gap-[6px] p-[6px] h-[96px] rounded-[10px]', page)} aria-hidden="true">
      <div className={clsx('w-[22px] rounded-[6px] border flex flex-col items-center gap-[5px] pt-[6px]', rail)}>
        <span className={clsx('w-[10px] h-[10px] rounded-[3px]', accent)} />
        <span className={clsx('w-[10px] h-[3px] rounded-full', line)} />
        <span className={clsx('w-[10px] h-[3px] rounded-full', line)} />
      </div>
      <div className="flex-1 flex flex-col gap-[6px]">
        <div className={clsx('h-[16px] rounded-[5px]', card)} />
        <div className="flex-1 grid grid-cols-3 gap-[6px]">
          <div className={clsx('rounded-[5px]', card)} />
          <div className={clsx('rounded-[5px]', card)} />
          <div className={clsx('rounded-[5px]', card)} />
        </div>
      </div>
    </div>
  );
};

export const AppearanceSettings = () => {
  const t = useT();
  const [mode, setMode] = useThemeMode();
  const copy: Record<ThemeMode, [string, string]> = {
    mix: [t('theme_mix', 'Mix'), t('theme_mix_description', 'Dark navigation with light content. The default.')],
    light: [t('theme_light', 'Light'), t('theme_light_description', 'Light everywhere. Good for bright rooms.')],
    dark: [t('theme_dark', 'Dark'), t('theme_dark_description', 'Dark everywhere. Easier on the eyes at night.')],
  };
  return (
    <div className="flex flex-col gap-[16px]">
      <SettingsHeader
        title={t('appearance', 'Appearance')}
        description={t('appearance_description', 'Choose how QueueUp looks on this device.')}
      />
      <SettingsSection title={t('theme', 'Theme')} bodyClassName="py-[20px]">
      <div role="radiogroup" aria-label={t('theme', 'Theme')} className="grid grid-cols-3 tablet:grid-cols-1 gap-[12px]">
        {THEME_MODES.map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            onClick={() => setMode(m)}
            className={clsx(
              'text-start flex flex-col gap-[10px] p-[10px] rounded-[12px] border transition-colors outline-none focus-visible:ring-2 focus-visible:ring-btnPrimary',
              mode === m
                ? 'border-btnPrimary ring-1 ring-inset ring-btnPrimary'
                : 'border-newBorder hover:border-newSep'
            )}
          >
            <Preview mode={m} />
            <span className="flex items-center gap-[8px]">
              <span className={clsx('w-[16px] h-[16px] rounded-full border-2 flex items-center justify-center', mode === m ? 'border-btnPrimary' : 'border-textItemBlur')}>
                {mode === m && <span className="w-[8px] h-[8px] rounded-full bg-btnPrimary" />}
              </span>
              <span className="text-[14px] font-[600]">{copy[m][0]}</span>
            </span>
            <span className="text-[13px] leading-[18px] text-textItemBlur">{copy[m][1]}</span>
          </button>
        ))}
      </div>
      </SettingsSection>
    </div>
  );
};
