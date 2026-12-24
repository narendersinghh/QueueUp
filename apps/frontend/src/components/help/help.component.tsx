'use client';

import { FC, useEffect } from 'react';
import { create } from 'zustand';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import clsx from 'clsx';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import type { HelpGuideKey } from '@gitroom/frontend/components/help/help.guides';

// the texts load with the panel, on the first click
const HelpPanel = dynamic(
  () =>
    import('@gitroom/frontend/components/help/help.panel').then(
      (mod) => mod.HelpPanel
    ),
  { ssr: false }
);

interface HelpState {
  guide?: HelpGuideKey;
  topic?: string;
  open: (guide: HelpGuideKey, topic?: string) => void;
  close: () => void;
}

export const useHelp = create<HelpState>()((set) => ({
  open: (guide, topic) => set({ guide, topic }),
  close: () => set({ guide: undefined, topic: undefined }),
}));

const PAGES: [string, HelpGuideKey][] = [
  ['/home', 'home'],
  ['/launches', 'calendar'],
  ['/creatives', 'creatives'],
  ['/agents', 'agent'],
  ['/analytics', 'analytics'],
  ['/media', 'media'],
  ['/post-tools', 'post-tools'],
  ['/settings', 'settings'],
  ['/logs', 'logs'],
];

const questionMark = (size: number) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9" />
    <path d="M9.6 9.4a2.5 2.5 0 0 1 4.9.7c0 1.7-2.5 2-2.5 3.7M12 16.9h.01" />
  </svg>
);

// The "?" of the top bar: what the open page is for and how to use it
export const HelpButton: FC = () => {
  const t = useT();
  const path = usePathname();
  const { guide, open, close } = useHelp();
  const page = PAGES.find(([start]) => path.indexOf(start) === 0)?.[1];

  // the help is about the page it was opened on
  useEffect(() => {
    close();
  }, [path]);

  return (
    <button
      type="button"
      onClick={() => (guide ? close() : open(page || 'calendar'))}
      aria-expanded={!!guide}
      aria-label={t('help_for_page', 'Help for this page')}
      title={t('help_for_page', 'Help for this page')}
      className="w-[36px] h-[36px] rounded-[10px] flex items-center justify-center hover:bg-boxHover hover:text-newTextColor transition-colors"
    >
      {questionMark(20)}
    </button>
  );
};

// where the panel shows, over the windows too
export const ShowHelp: FC = () => {
  const guide = useHelp((state) => state.guide);
  return guide ? <HelpPanel /> : null;
};

// A small "?" next to a title, it opens the panel on one topic
export const HelpTip: FC<{
  guide: HelpGuideKey;
  topic?: string;
  label: string;
  className?: string;
}> = ({ guide, topic, label, className }) => {
  const t = useT();
  const open = useHelp((state) => state.open);
  const name = `${t('help_about', 'Help about')} ${label}`;
  return (
    <button
      type="button"
      onClick={() => open(guide, topic)}
      aria-label={name}
      title={name}
      className={clsx(
        'shrink-0 w-[28px] h-[28px] rounded-[8px] inline-flex items-center justify-center text-textItemBlur hover:text-newTextColor hover:bg-boxHover transition-colors',
        className
      )}
    >
      {questionMark(17)}
    </button>
  );
};
