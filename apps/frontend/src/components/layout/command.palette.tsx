'use client';

import React, {
  FC,
  Fragment,
  ReactNode,
  useCallback,
  useEffect,
  useState,
} from 'react';
import dynamic from 'next/dynamic';
import { createPortal } from 'react-dom';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import {
  isModalOpen,
  useModals,
} from '@gitroom/frontend/components/layout/new-modal';

// the list of commands loads the first time the palette opens
const loadDialog = () =>
  import('@gitroom/frontend/components/layout/command.palette.dialog');
const CommandPaletteDialog = dynamic(
  () => loadDialog().then((mod) => mod.CommandPaletteDialog),
  { ssr: false }
);

export const isMacPlatform = () =>
  typeof navigator !== 'undefined' &&
  /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

// touch screens have no keyboard shortcuts
export const isTouchScreen = () =>
  typeof window !== 'undefined' &&
  window.matchMedia('(hover: none) and (pointer: coarse)').matches;

export const Kbd: FC<{ children: ReactNode }> = ({ children }) => (
  <kbd className="min-w-[22px] h-[22px] px-[6px] rounded-[6px] border border-newBorder bg-newBgColor text-textItemBlur font-sans text-[11px] font-[600] leading-none inline-flex items-center justify-center">
    {children}
  </kbd>
);

const ShortcutsHelp: FC = () => {
  const t = useT();
  const mod = isMacPlatform() ? '⌘' : 'Ctrl';
  // `or`: either key does it, otherwise the keys are pressed together
  const sections: {
    title: string;
    rows: { keys: string[]; label: string; or?: boolean }[];
  }[] = [
    {
      title: t('everywhere', 'Everywhere'),
      rows: [
        {
          keys: [mod, 'K'],
          label: t('open_command_palette', 'Open the command palette'),
        },
      ],
    },
    {
      title: t('calendar', 'Calendar'),
      rows: [
        { keys: ['C'], label: t('create_new_post', 'Create Post') },
        { keys: ['T'], label: t('go_to_today', 'Go to today') },
        {
          keys: ['←', 'K'],
          or: true,
          label: t('previous_period', 'Previous day, week or month'),
        },
        {
          keys: ['→', 'J'],
          or: true,
          label: t('next_period', 'Next day, week or month'),
        },
        { keys: ['D'], label: t('day_view', 'Day view') },
        { keys: ['W'], label: t('week_view', 'Week view') },
        { keys: ['M'], label: t('month_view', 'Month view') },
        { keys: ['L'], label: t('list_view', 'List view') },
        { keys: ['/'], label: t('search_channels', 'Search channels') },
        { keys: ['?'], label: t('keyboard_shortcuts', 'Keyboard shortcuts') },
      ],
    },
  ];
  return (
    <div className="flex flex-col gap-[20px] whitespace-normal">
      {sections.map((section) => (
        <div key={section.title} className="flex flex-col">
          <div className="text-[12px] font-[600] uppercase tracking-[0.04em] text-textItemBlur mb-[6px]">
            {section.title}
          </div>
          {section.rows.map(({ keys, label, or }) => (
            <div
              key={label}
              className="flex items-center gap-[12px] h-[36px] border-b border-newTableBorder last:border-b-0"
            >
              <div className="flex-1 text-[14px] text-newTextColor">{label}</div>
              <div className="flex items-center gap-[4px]">
                {keys.map((key, index) => (
                  <Fragment key={index}>
                    {index > 0 && or && (
                      <span className="text-[11px] text-textItemBlur">
                        {t('or', 'or')}
                      </span>
                    )}
                    <Kbd>{key}</Kbd>
                  </Fragment>
                ))}
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
};

export const useShortcutsHelp = () => {
  const modal = useModals();
  const t = useT();
  return useCallback(() => {
    modal.openModal({
      id: 'keyboard-shortcuts',
      title: t('keyboard_shortcuts', 'Keyboard shortcuts'),
      size: 460,
      closeOnClickOutside: true,
      closeOnEscape: true,
      children: <ShortcutsHelp />,
    });
  }, [modal, t]);
};

// Search button of the top bar, and Ctrl+K / ⌘K from anywhere
export const CommandPalette: FC = () => {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [mac, setMac] = useState(false);

  useEffect(() => {
    setMac(isMacPlatform());
    const onKey = (e: KeyboardEvent) => {
      if (
        (e.metaKey || e.ctrlKey) &&
        !e.altKey &&
        !e.shiftKey &&
        e.key.toLowerCase() === 'k'
      ) {
        // not over the post editor or another modal
        if (isModalOpen()) {
          return;
        }
        e.preventDefault();
        setOpen((current) => !current);
      }
    };
    window.addEventListener('keydown', onKey);
    // loaded once the page is up, so the first Ctrl+K opens at once
    const timeout = setTimeout(loadDialog, 4000);
    return () => {
      window.removeEventListener('keydown', onKey);
      clearTimeout(timeout);
    };
  }, []);

  const close = useCallback(() => setOpen(false), []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        onMouseEnter={loadDialog}
        aria-label={t('search_or_jump', 'Search or jump to')}
        aria-haspopup="dialog"
        className="h-[36px] ps-[10px] pe-[6px] mobile:p-0 mobile:w-[36px] mobile:justify-center rounded-[10px] border border-newBorder mobile:border-transparent bg-newBgColor mobile:bg-transparent text-textItemBlur hover:text-newTextColor hover:bg-boxHover flex items-center gap-[8px] transition-colors"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.8" />
          <path d="m20 20-3.5-3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
        <span className="text-[13px] me-[18px] tablet:me-[4px] mobile:hidden">
          {t('search', 'Search')}
        </span>
        <span className="flex items-center gap-[2px] mobile:hidden">
          <Kbd>{mac ? '⌘' : 'Ctrl'}</Kbd>
          <Kbd>K</Kbd>
        </span>
      </button>
      {/* on the body: out of the top bar (its stacking and its dark colours in Mix) */}
      {open && createPortal(<CommandPaletteDialog onClose={close} />, document.body)}
    </>
  );
};
