'use client';

import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import useCookie from 'react-use-cookie';
import EventEmitter from 'events';
import clsx from 'clsx';
import { useT } from '@gitroom/react/translation/get.transation.service.client';

export const modeEmitter = new EventEmitter();

import {
  ThemeMode,
  THEME_MODES,
  DEFAULT_THEME,
  normalizeMode,
  bodyThemeClass,
  contentScheme,
} from '@gitroom/frontend/components/layout/theme.mode';
export type { ThemeMode };

export const applyThemeMode = (mode: ThemeMode) => {
  document.body.classList.remove('dark', 'light', 'mix');
  bodyThemeClass(mode)
    .split(' ')
    .forEach((c) => document.body.classList.add(c));
  try {
    localStorage.setItem('mode', contentScheme(mode));
  } catch (e) {}
};

export const useThemeMode = () => {
  const [mode, setCookie] = useCookie('mode', DEFAULT_THEME);
  const current = normalizeMode(mode);
  // follow a change made by another control (command palette, settings)
  useEffect(() => {
    const follow = (next: ThemeMode) => {
      setCookie(next, { days: 365, SameSite: 'Lax' });
    };
    modeEmitter.on('mode', follow);
    return () => {
      modeEmitter.off('mode', follow);
    };
  }, []);
  const setMode = useCallback((next: ThemeMode) => {
    setCookie(next, { days: 365, SameSite: 'Lax' });
    applyThemeMode(next);
    modeEmitter.emit('mode', next);
  }, []);
  return [current, setMode] as const;
};

const icons: Record<ThemeMode, ReactNode> = {
  mix: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="3" stroke="currentColor" strokeWidth="1.6" />
      <path d="M3 7a3 3 0 0 1 3-3h3v16H6a3 3 0 0 1-3-3V7Z" fill="currentColor" />
    </svg>
  ),
  light: (
    <svg width="20" height="20" viewBox="0 0 22 22" fill="none" aria-hidden="true">
      <path d="M10.75 1V3M10.75 19V21M2.75 11H0.75M5.06 5.31L3.65 3.9M16.44 5.31L17.85 3.9M5.06 16.69L3.65 18.1M16.44 16.69L17.85 18.1M20.75 11H18.75M15.75 11C15.75 13.76 13.51 16 10.75 16C7.99 16 5.75 13.76 5.75 11C5.75 8.24 7.99 6 10.75 6C13.51 6 15.75 8.24 15.75 11Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  dark: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M21.63 12.9A8.4 8.4 0 0 1 11.1 2.38a9.65 9.65 0 1 0 10.53 10.52Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
};

// Top bar button with a small menu
const ModeComponent = () => {
  const t = useT();
  const [mode, setMode] = useThemeMode();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    applyThemeMode(mode);
  }, [mode]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  const labels: Record<ThemeMode, [string, string]> = {
    mix: [t('theme_mix', 'Mix'), t('theme_mix_hint', 'Dark side panel, light content')],
    light: [t('theme_light', 'Light'), t('theme_light_hint', 'Everything light')],
    dark: [t('theme_dark', 'Dark'), t('theme_dark_hint', 'Everything dark')],
  };

  return (
    <div ref={ref} className="relative">
      <button type="button" aria-haspopup="menu" aria-expanded={open} title={t('theme', 'Theme')} onClick={() => setOpen(!open)} className="flex items-center justify-center w-[36px] h-[36px] rounded-[10px] hover:bg-boxHover hover:text-newTextColor select-none">
        {icons[mode]}
      </button>
      {open && (
        <div role="menu" className="absolute end-0 top-[44px] z-[600] w-[240px] p-[6px] rounded-[14px] bg-newBgColorInner border border-newBorder shadow-menu">
          {THEME_MODES.map((m) => (
            <button key={m} role="menuitemradio" aria-checked={mode === m} type="button" onClick={() => { setMode(m); setOpen(false); }} className={clsx('w-full flex items-center gap-[12px] p-[10px] rounded-[10px] text-start transition-colors', mode === m ? 'bg-boxFocused text-textItemFocused' : 'text-newTextColor hover:bg-boxHover')}>
              {icons[m]}
              <span className="flex flex-col">
                <span className="text-[14px] font-[600]">{labels[m][0]}</span>
                <span className={clsx('text-[12px]', mode === m ? 'opacity-80' : 'text-textItemBlur')}>{labels[m][1]}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
export default ModeComponent;
