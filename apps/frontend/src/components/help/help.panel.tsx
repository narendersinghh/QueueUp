'use client';

import { FC, useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { useHelp } from '@gitroom/frontend/components/help/help.component';
import { HelpTopicText } from '@gitroom/frontend/components/help/help.text';
import {
  HELP_GUIDES,
  HelpGuide,
  HelpTopic,
} from '@gitroom/frontend/components/help/help.guides';
import { useShortcutsHelp } from '@gitroom/frontend/components/layout/command.palette';
import {
  ChevronDownIcon,
  CloseIcon,
} from '@gitroom/frontend/components/ui/icons';

const Topic: FC<{
  topic: HelpTopic;
  guide: HelpGuide;
  showGuide?: boolean;
  open: boolean;
  toggle: () => void;
}> = ({ topic, guide, showGuide, open, toggle }) => {
  const t = useT();
  return (
    <li id={`help-${guide.key}-${topic.id}`}>
      <h3>
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          className="w-full min-h-[48px] px-[20px] py-[12px] flex items-center gap-[12px] text-start hover:bg-boxHover transition-colors"
        >
          <span className="flex-1 min-w-0 flex flex-col">
            {showGuide && (
              <span className="text-[12px] text-textItemBlur">
                {guide.title}
              </span>
            )}
            <span className="text-[14px] font-[600] text-newTextColor">
              {topic.title}
            </span>
          </span>
          <ChevronDownIcon rotated={open} className="text-textItemBlur" />
        </button>
      </h3>
      {open && (
        <div className="px-[20px] pb-[16px] flex flex-col gap-[12px]">
          <HelpTopicText topic={topic} />
          <a
            href={`/docs/${guide.key}#${topic.id}`}
            target="_blank"
            rel="noreferrer"
            className="self-start text-[13px] font-[600] text-newTableTextFocused hover:underline"
          >
            {t('open_in_documentation', 'Open in the documentation')}
          </a>
        </div>
      )}
    </li>
  );
};

// Beside the page and not over it, so the steps can be followed while reading
export const HelpPanel: FC = () => {
  const t = useT();
  const user = useUser();
  const shortcuts = useShortcutsHelp();
  const { guide: key, topic, open: openHelp, close } = useHelp();
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<string>();
  const panel = useRef<HTMLElement>(null);

  // designers and content creators only read about what they can open
  const guides = useMemo(
    () =>
      user?.creativeOnly
        ? HELP_GUIDES.filter((guide) => guide.creative).map((guide) => ({
            ...guide,
            topics: guide.creative!,
          }))
        : HELP_GUIDES,
    [user?.creativeOnly]
  );
  const guide = guides.find((p) => p.key === key) || guides[0];

  useEffect(() => {
    setSearch('');
    setOpen(topic ? `${key}-${topic}` : undefined);
    if (topic) {
      setTimeout(
        () =>
          document
            .getElementById(`help-${key}-${topic}`)
            ?.scrollIntoView({ block: 'start' }),
        0
      );
    }
  }, [key, topic]);

  // Escape closes the help and not the window under it
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      before?.focus?.();
    };
  }, []);

  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const found = words.length
    ? guides.flatMap((p) =>
        p.topics
          .filter((item) => {
            const text = [
              item.title,
              item.text,
              item.tip,
              ...(item.steps || []),
            ]
              .join(' ')
              .replace(/\*\*/g, '')
              .toLowerCase();
            return words.every((word) => text.includes(word));
          })
          .map((item) => ({ guide: p, topic: item }))
      )
    : guide.topics.map((item) => ({ guide, topic: item }));

  return (
    <aside
      ref={panel}
      tabIndex={-1}
      aria-label={t('help', 'Help')}
      className="fixed z-[800] end-0 inset-y-0 w-[400px] mobile:w-full flex flex-col bg-newBgColorInner text-newTextColor border-s border-newBorder shadow-menu outline-none text-start"
    >
      <div className="h-[64px] shrink-0 px-[20px] flex items-center gap-[12px] border-b border-newBorder">
        <h2 className="flex-1 font-heading text-[18px] font-[600]">
          {t('help', 'Help')}
        </h2>
        <button
          type="button"
          onClick={close}
          aria-label={t('close_help', 'Close help')}
          className="w-[36px] h-[36px] mobile:w-[44px] mobile:h-[44px] -me-[8px] rounded-[10px] flex items-center justify-center text-textItemBlur hover:text-newTextColor hover:bg-boxHover transition-colors"
        >
          <CloseIcon />
        </button>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
        <div className="p-[20px] flex flex-col gap-[14px]">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label={t('search_the_help', 'Search the help')}
            placeholder={t('search_the_help', 'Search the help')}
            className="h-[40px] w-full px-[12px] rounded-[10px] bg-newBgColor border border-btnBorder text-[14px] placeholder:text-textItemBlur outline-none focus:border-btnPrimary"
          />
          {!words.length && (
            <div className="flex flex-col gap-[4px]">
              <div className="font-heading text-[16px] font-[600]">
                {guide.title}
              </div>
              <p className="text-[14px] leading-[1.5] text-textItemBlur">
                {guide.summary}
              </p>
            </div>
          )}
          {!!words.length && !found.length && (
            <p className="text-[14px] text-textItemBlur">
              {t(
                'help_nothing_found',
                'Nothing found. Try one simple word, like "reconnect".'
              )}
            </p>
          )}
        </div>
        <ul className="border-t border-newTableBorder divide-y divide-newTableBorder">
          {found.map((item) => {
            const id = `${item.guide.key}-${item.topic.id}`;
            return (
              <Topic
                key={id}
                {...item}
                showGuide={!!words.length}
                open={open === id}
                toggle={() => setOpen(open === id ? undefined : id)}
              />
            );
          })}
        </ul>
        {!words.length && (
          <div className="p-[20px] border-t border-newTableBorder flex flex-col gap-[10px]">
            <div className="text-[13px] font-[600] text-textItemBlur">
              {t('help_other_pages', 'Help about something else')}
            </div>
            <div className="flex flex-wrap gap-[8px]">
              {guides.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => openHelp(p.key)}
                  aria-current={p.key === guide.key ? 'true' : undefined}
                  className={clsx(
                    'h-[34px] mobile:h-[44px] px-[12px] rounded-[10px] border text-[13px] font-[500] transition-colors',
                    p.key === guide.key
                      ? 'border-transparent bg-boxFocused text-textItemFocused'
                      : 'border-btnBorder bg-btnSimple text-btnText hover:bg-btnHover'
                  )}
                >
                  {p.title}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
      <div className="shrink-0 px-[20px] py-[12px] border-t border-newBorder flex items-center justify-between gap-[12px] text-[13px] font-[600] text-newTableTextFocused">
        <a
          href={`/docs/${guide.key}`}
          target="_blank"
          rel="noreferrer"
          className="hover:underline py-[6px]"
        >
          {t('all_documentation', 'All documentation')}
        </a>
        {!user?.creativeOnly && (
          <button
            type="button"
            onClick={shortcuts}
            className="hover:underline py-[6px] mobile:hidden"
          >
            {t('keyboard_shortcuts', 'Keyboard shortcuts')}
          </button>
        )}
      </div>
    </aside>
  );
};
