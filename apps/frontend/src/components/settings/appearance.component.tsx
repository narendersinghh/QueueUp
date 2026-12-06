'use client';

import React, { FC } from 'react';
import clsx from 'clsx';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useThemeMode } from '@gitroom/frontend/components/layout/mode.component';
import { THEME_MODES, ThemeMode } from '@gitroom/frontend/components/layout/theme.mode';

// Small picture of the app in each theme: side rail, panel, content cards
const Preview: FC<{ mode: ThemeMode }> = ({ mode }) => {
  const rail = mode === 'light' ? 'bg-[#ffffff] border-[#e6e6ef]' : 'bg-[#0e0e10] border-[#2a2a30]';
  const page = mode === 'dark' ? 'bg-[#17171a]' : 'bg-[#f3f4f8]';
  const card = mode === 'dark' ? 'bg-[#232327]' : 'bg-[#ffffff]';
  const line = mode === 'dark' ? 'bg-[#3a3a40]' : 'bg-[#e1e3ec]';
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
    <div className="flex flex-col">
      <h3 className="text-[20px]">{t('appearance', 'Appearance')}</h3>
      <div className="text-textItemBlur mt-[4px]">
        {t('appearance_description', 'Choose how QueueUp looks on this device.')}
      </div>
      <div role="radiogroup" aria-label={t('theme', 'Theme')} className="mt-[16px] grid grid-cols-3 tablet:grid-cols-1 gap-[16px] max-w-[760px]">
        {THEME_MODES.map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            onClick={() => setMode(m)}
            className={clsx(
              'text-start flex flex-col gap-[12px] p-[12px] rounded-[14px] border-2 transition-colors',
              mode === m ? 'border-btnPrimary' : 'border-newBorder hover:border-textItemBlur'
            )}
          >
            <Preview mode={m} />
            <span className="flex items-center gap-[8px]">
              <span className={clsx('w-[16px] h-[16px] rounded-full border-2 flex items-center justify-center', mode === m ? 'border-btnPrimary' : 'border-textItemBlur')}>
                {mode === m && <span className="w-[8px] h-[8px] rounded-full bg-btnPrimary" />}
              </span>
              <span className="text-[15px] font-[600]">{copy[m][0]}</span>
            </span>
            <span className="text-[13px] text-textItemBlur">{copy[m][1]}</span>
          </button>
        ))}
      </div>
    </div>
  );
};
