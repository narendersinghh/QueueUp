'use client';

import React, {
  FC,
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import clsx from 'clsx';
import { useRouter } from 'next/navigation';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useVisibleMenuItems } from '@gitroom/frontend/components/layout/top.menu';
import { useSettingsGroups } from '@gitroom/frontend/components/layout/settings.component';
import { usePostToolsGroups } from '@gitroom/frontend/components/post-tools/post.tools.component';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { useReconnectChannel } from '@gitroom/frontend/components/layout/use.reconnect.channel';
import { useThemeMode } from '@gitroom/frontend/components/layout/mode.component';
import { THEME_MODES } from '@gitroom/frontend/components/layout/theme.mode';
import { useIntegrationList } from '@gitroom/frontend/components/launches/helpers/use.integration.list';
import {
  CalendarCommands,
  useCalendarCommand,
} from '@gitroom/frontend/components/launches/helpers/use.calendar.command';
import {
  clientColor,
  clientInitials,
} from '@gitroom/frontend/components/launches/select.customer';
import { SettingsIcon } from '@gitroom/frontend/components/settings/settings.ui';
import { PlatformIcon } from '@gitroom/frontend/components/ui/platform.icon.component';
import ImageWithFallback from '@gitroom/react/helpers/image.with.fallback';
import {
  Kbd,
  useShortcutsHelp,
} from '@gitroom/frontend/components/layout/command.palette';

interface PaletteItem {
  id: string;
  group: string;
  label: string;
  // also searched, not shown
  keywords?: string;
  hint?: string;
  icon: ReactNode;
  shortcut?: string;
  end?: ReactNode;
  // only listed when searching (long lists like the settings tabs)
  searchOnly?: boolean;
  // a long group: only its first items are listed
  limited?: boolean;
  run: () => void;
}

// 0 = no match. Whole words and starts of words first, then the letters in order
const matchScore = (text: string, query: string) => {
  const value = text.toLowerCase();
  const index = value.indexOf(query);
  if (index === 0) return 4;
  if (index > 0) return /[\s\-_./·]/.test(value[index - 1]) ? 3 : 2;
  let position = 0;
  for (const letter of query) {
    position = value.indexOf(letter, position);
    if (position === -1) return 0;
    position++;
  }
  return 1;
};

// for texts that are not on screen: letters spread over a long list of words
// would match nearly everything
const wordScore = (text: string, query: string) => {
  const score = matchScore(text, query);
  return score > 1 ? score : 0;
};

const itemScore = (item: PaletteItem, query: string) => {
  let total = 0;
  for (const word of query.split(/\s+/).filter(Boolean)) {
    const score = Math.max(
      matchScore(item.label, word) * 2,
      wordScore(`${item.keywords || ''} ${item.hint || ''}`, word)
    );
    if (!score) return 0;
    total += score;
  }
  return total;
};

const icon = (path: ReactNode) => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {path}
  </svg>
);

// what people call the things of each settings tab, only searched
const SETTINGS_WORDS: Record<string, string> = {
  global_settings:
    'time zone timezone date format clock picture photo email password sign in profile notifications',
  appearance: 'theme dark light colour color mode',
  teams:
    'invite designer content creator manager role member people user rename workspace permission access client',
  storage: 'delete files clean space disk retention days logs errors activity',
  ai: 'openai chatgpt claude gemini key model images text',
  integrations: 'canva heygen video design connect',
  agents: 'api key mcp chatgpt claude zapier n8n make token developer',
  webhooks: 'url notify zapier n8n make automation',
  apps: 'access permission revoke disconnect chatgpt claude',
  setup_check: 'keys network platform not set up missing env',
  legal: 'privacy policy terms imprint contact',
  updates: 'version upgrade update new',
};

// long groups (clients, channels) show their first ones until searching
const GROUP_LIMIT = 6;

export const CommandPaletteDialog: FC<{ onClose: () => void }> = ({
  onClose,
}) => {
  const t = useT();
  const router = useRouter();
  const user = useUser();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const { firstMenu, secondMenu } = useVisibleMenuItems();
  const { groups: settingsGroups } = useSettingsGroups(true);
  const toolsGroups = usePostToolsGroups();
  const [mode, setMode] = useThemeMode();
  const { data: integrations } = useIntegrationList();
  const openShortcuts = useShortcutsHelp();

  // the focus goes back where it was when the palette closes
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    inputRef.current?.focus();
    return () => {
      previous?.focus?.();
    };
  }, []);

  const reconnect = useReconnectChannel();
  const sendCommand = useCalendarCommand();
  const calendar = useCallback(
    <K extends keyof CalendarCommands>(name: K, payload: CalendarCommands[K]) =>
      () =>
        sendCommand(name, payload),
    [sendCommand]
  );

  const items = useMemo(() => {
    const actionsGroup = t('actions', 'Actions');
    const pagesGroup = t('pages', 'Pages');
    const clientsGroup = t('clients', 'Clients');
    const channelsGroup = t('channels', 'Channels');
    const channels = ((integrations || []) as any[]).filter(
      (p) => !p.disabled && !p.inBetweenSteps && !p.refreshNeeded
    );
    const disconnected = ((integrations || []) as any[]).filter(
      (p) => !p.disabled && !p.inBetweenSteps && p.refreshNeeded
    );

    const themeLabels = {
      mix: t('theme_mix', 'Mix'),
      light: t('theme_light', 'Light'),
      dark: t('theme_dark', 'Dark'),
    };

    const list: PaletteItem[] = [
      ...(channels.length
        ? [
            {
              id: 'create-post',
              group: actionsGroup,
              label: t('create_new_post', 'Create post'),
              keywords: 'new schedule write',
              shortcut: 'C',
              icon: icon(<path d="M12 5v14M5 12h14" />),
              run: calendar('create-post', {}),
            },
          ]
        : []),
      ...(user?.creativeOnly
        ? []
        : [
            {
              id: 'add-channel',
              group: actionsGroup,
              label: t('add_channel', 'Add channel'),
              keywords: 'connect account integration social',
              icon: icon(
                <path d="M9.5 14.5 14.5 9.5M10.5 6.5l1.3-1.3a4 4 0 0 1 5.7 5.7l-1.3 1.3M13.5 17.5l-1.3 1.3a4 4 0 0 1-5.7-5.7l1.3-1.3" />
              ),
              run: calendar('add-channel', {}),
            },
            {
              id: 'today',
              group: actionsGroup,
              label: t('go_to_today', 'Go to today'),
              keywords: 'calendar now date',
              shortcut: 'T',
              icon: icon(
                <>
                  <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
                  <path d="M3.5 10h17M8 3v4M16 3v4" />
                  <circle cx="12" cy="15" r="1.2" fill="currentColor" />
                </>
              ),
              run: calendar('today', {}),
            },
            {
              id: 'failed-posts',
              group: actionsGroup,
              label: t('show_failed_posts', 'Show failed posts'),
              keywords: 'error status filter',
              icon: icon(
                <>
                  <circle cx="12" cy="12" r="8.5" />
                  <path d="M12 8v4.5M12 16h.01" />
                </>
              ),
              run: calendar('status', { state: 'failed', list: true }),
            },
            {
              id: 'client-report',
              group: actionsGroup,
              label: t('client_report', 'Client report'),
              keywords: 'monthly pdf csv',
              icon: icon(<path d="M5 20V10M12 20V4M19 20v-7" />),
              run: calendar('report', {}),
            },
            {
              id: 'share-for-review',
              group: actionsGroup,
              label: t('share_for_review', 'Share for review'),
              keywords: 'client approve link',
              icon: icon(
                <path d="M12 15V4m0 0L8 8m4-4 4 4M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4" />
              ),
              run: calendar('share-for-review', {}),
            },
          ]),
      {
        id: 'shortcuts',
        group: actionsGroup,
        label: t('keyboard_shortcuts', 'Keyboard shortcuts'),
        keywords: 'keys help hotkeys',
        shortcut: '?',
        icon: icon(
          <>
            <rect x="2.5" y="6" width="19" height="12" rx="2.5" />
            <path d="M6.5 10h.01M10 10h.01M14 10h.01M17.5 10h.01M8 14h8" />
          </>
        ),
        run: openShortcuts,
      },
      ...THEME_MODES.map((m) => ({
        id: `theme-${m}`,
        group: actionsGroup,
        label: `${t('switch_theme', 'Switch theme')}: ${themeLabels[m]}`,
        keywords: 'appearance mode color',
        hint: m === mode ? t('current', 'Current') : undefined,
        icon: icon(
          m === 'dark' ? (
            <path d="M20.5 13.4A8 8 0 0 1 10.6 3.5a8.5 8.5 0 1 0 9.9 9.9Z" />
          ) : m === 'light' ? (
            <>
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
            </>
          ) : (
            <>
              <rect x="3" y="4" width="18" height="16" rx="3" />
              <path d="M9 4v16" />
            </>
          )
        ),
        run: () => setMode(m),
      })),
      ...[
        { page: t('settings', 'Settings'), path: '/settings', groups: settingsGroups },
        { page: t('post_tools', 'Post tools'), path: '/post-tools', groups: toolsGroups },
      ].flatMap(({ page, path, groups }) =>
        groups.flatMap((sectionGroup) =>
          sectionGroup.items.map((item) => ({
            id: `settings-${item.tab}`,
            group: actionsGroup,
            label: `${page}: ${item.label}`,
            keywords: `${sectionGroup.name} ${item.description} ${
              SETTINGS_WORDS[item.tab] || ''
            } preferences settings`,
            searchOnly: true,
            icon: <SettingsIcon name={item.icon} />,
            run: () => router.push(`${path}?tab=${item.tab}`),
          }))
        )
      ),
      ...[...firstMenu, ...secondMenu].map((item) => ({
        id: `page-${item.path}`,
        group: pagesGroup,
        label: item.name,
        keywords: 'go open page',
        icon: (
          <span className="w-[18px] h-[18px] flex items-center justify-center [&>svg]:max-w-[18px] [&>svg]:max-h-[18px]">
            {item.icon}
          </span>
        ),
        run: () => {
          if (item.onClick) {
            item.onClick();
          } else if (item.path.indexOf('http') === 0) {
            window.open(item.path, '_blank');
          } else {
            router.push(item.path);
          }
        },
      })),
    ];

    // client folders of the channels panel
    const byClient: Record<
      string,
      { id: string; name: string; total: number }
    > = {};
    for (const channel of channels) {
      if (channel.customer?.id) {
        byClient[channel.customer.id] = byClient[channel.customer.id] || {
          id: channel.customer.id,
          name: channel.customer.name || '',
          total: 0,
        };
        byClient[channel.customer.id].total++;
      }
    }
    const clients = Object.values(byClient).sort((a, b) =>
      a.name.localeCompare(b.name)
    );

    if (clients.length) {
      list.push({
        id: 'client-all',
        group: clientsGroup,
        limited: true,
        label: t('all_clients', 'All clients'),
        hint: t('show_every_client', 'Show every client in the calendar'),
        icon: icon(
          <>
            <circle cx="9" cy="8" r="3.5" />
            <path d="M2.5 19.5a6.5 6.5 0 0 1 13 0M16 4.8a3.5 3.5 0 0 1 0 6.4M21.5 19.5a6.5 6.5 0 0 0-4-6" />
          </>
        ),
        run: calendar('customer', { customer: '' }),
      });
    }
    for (const client of clients) {
      list.push({
        id: `client-${client.id}`,
        group: clientsGroup,
        limited: true,
        label: client.name,
        hint: `${t('show_in_calendar', 'Show in calendar')} · ${client.total} ${
          client.total === 1
            ? t('channel', 'channel')
            : t('channels_lower', 'channels')
        }`,
        icon: (
          <span
            className="w-[22px] h-[22px] rounded-[6px] text-white text-[10px] font-[700] flex items-center justify-center"
            style={{ backgroundColor: clientColor(client.id) }}
          >
            {clientInitials(client.name)}
          </span>
        ),
        run: calendar('customer', { customer: client.id }),
      });
    }

    // the ones that need something come first
    for (const channel of [...disconnected, ...channels]) {
      const platform =
        channel.identifier.charAt(0).toUpperCase() +
        channel.identifier.slice(1);
      const lost = !!channel.refreshNeeded;
      list.push({
        id: `channel-${channel.id}`,
        group: channelsGroup,
        limited: true,
        label: channel.name,
        keywords: `${channel.identifier} ${channel.customer?.name || ''} ${
          lost ? 'disconnected reconnect login' : ''
        }`,
        hint: [
          !lost && t('create_new_post', 'Create post'),
          platform,
          channel.customer?.name,
        ]
          .filter(Boolean)
          .join(' · '),
        icon: (
          <ImageWithFallback
            fallbackSrc="/no-picture.jpg"
            src={channel.picture || '/no-picture.jpg'}
            className="rounded-full min-w-[22px] min-h-[22px] object-cover"
            alt=""
            width={22}
            height={22}
          />
        ),
        end: (
          <>
            {lost && (
              <span className="shrink-0 text-[12px] font-[500] text-red-600 dark:text-red-400">
                {t('channel_disconnected_reconnect', 'Disconnected · Reconnect')}
              </span>
            )}
            <PlatformIcon identifier={channel.identifier} size={16} />
          </>
        ),
        run: lost
          ? () => reconnect(channel)
          : calendar('create-post', { integration: channel.id }),
      });
    }

    return list;
  }, [
    t,
    user?.creativeOnly,
    integrations,
    calendar,
    reconnect,
    openShortcuts,
    mode,
    setMode,
    settingsGroups,
    toolsGroups,
    firstMenu,
    secondMenu,
    router,
  ]);

  // the matches, grouped in the order of the groups above
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const byGroup: { name: string; items: PaletteItem[] }[] = [];
    const scored = q
      ? items
          .map((item) => ({ item, score: itemScore(item, q) }))
          .filter((p) => p.score > 0)
      : items
          .filter((item) => !item.searchOnly)
          .map((item) => ({ item, score: 0 }));
    for (const { item } of scored) {
      if (!byGroup.some((g) => g.name === item.group)) {
        byGroup.push({ name: item.group, items: [] });
      }
    }
    return byGroup.map((group) => {
      const inGroup = scored.filter((p) => p.item.group === group.name);
      // a stable sort: same score keeps the order above
      const sorted = q ? inGroup.sort((a, b) => b.score - a.score) : inGroup;
      return {
        name: group.name,
        items: (sorted[0]?.item.limited
          ? sorted.slice(0, q ? GROUP_LIMIT * 2 : GROUP_LIMIT)
          : sorted
        ).map((p) => p.item),
      };
    });
  }, [items, query]);

  const flat = useMemo(() => groups.flatMap((g) => g.items), [groups]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  useEffect(() => {
    listRef.current
      ?.querySelector('[data-active="true"]')
      ?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const choose = useCallback(
    (item?: PaletteItem) => {
      if (!item) return;
      onClose();
      item.run();
    },
    [onClose]
  );

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActive((current) => (flat.length ? (current + 1) % flat.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActive((current) =>
          flat.length ? (current - 1 + flat.length) % flat.length : 0
        );
      } else if (e.key === 'Enter') {
        e.preventDefault();
        choose(flat[active]);
      }
    },
    [flat, active, choose, onClose]
  );

  const activeItem = flat[active];
  let index = -1;

  return (
    <div
      className="fixed inset-0 z-[650] flex justify-center items-start p-[16px] pt-[12vh] mobile:p-0 bg-popup backdrop-blur-[4px] animate-fadeIn"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('command_palette', 'Command palette')}
        onKeyDown={onKeyDown}
        className="w-[640px] max-w-full max-h-[min(560px,76vh)] mobile:w-full mobile:max-h-[85dvh] flex flex-col bg-newBgColorInner text-newTextColor border border-newBorder mobile:border-t-0 mobile:border-x-0 rounded-[14px] mobile:rounded-t-none mobile:rounded-b-[16px] shadow-[0_24px_48px_-12px_rgba(16,24,40,0.28)] overflow-hidden"
      >
        <div className="flex items-center gap-[10px] h-[56px] px-[16px] border-b border-newBorder shrink-0">
          <svg
            className="text-textItemBlur shrink-0"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <circle
              cx="11"
              cy="11"
              r="7"
              stroke="currentColor"
              strokeWidth="1.8"
            />
            <path
              d="m20 20-3.5-3.5"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('command_palette_placeholder', 'Search or jump to…')}
            role="combobox"
            aria-expanded={true}
            aria-controls="command-palette-list"
            aria-activedescendant={
              activeItem ? `command-${activeItem.id}` : undefined
            }
            autoComplete="off"
            spellCheck={false}
            className="flex-1 min-w-0 h-full bg-transparent outline-none focus-visible:!outline-none text-[15px] placeholder:text-textItemBlur"
          />
          <button
            type="button"
            onClick={onClose}
            className="mobile:hidden"
            aria-label={t('close', 'Close')}
          >
            <Kbd>Esc</Kbd>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="hidden mobile:block text-[14px] font-[500] text-btnPrimary dark:text-newTextColor"
          >
            {t('cancel', 'Cancel')}
          </button>
        </div>
        <div
          ref={listRef}
          id="command-palette-list"
          role="listbox"
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-[6px] scrollbar scrollbar-thumb-newColColor scrollbar-track-newBgColorInner"
        >
          {flat.length === 0 && (
            <div className="py-[40px] text-center text-[13px] text-textItemBlur">
              {t('no_results', 'No results for')} “{query.trim()}”
            </div>
          )}
          {groups.map((group) => (
            <div key={group.name} role="group" aria-label={group.name}>
              <div className="px-[10px] pt-[10px] pb-[4px] text-[11px] font-[600] uppercase tracking-[0.06em] text-textItemBlur">
                {group.name}
              </div>
              {group.items.map((item) => {
                index++;
                const position = index;
                const isActive = position === active;
                return (
                  <div
                    key={item.id}
                    id={`command-${item.id}`}
                    role="option"
                    aria-selected={isActive}
                    data-active={isActive}
                    onMouseMove={() => !isActive && setActive(position)}
                    onClick={() => choose(item)}
                    className={clsx(
                      'flex items-center gap-[12px] h-[42px] px-[10px] rounded-[10px] cursor-pointer select-none',
                      isActive
                        ? 'bg-boxFocused text-textItemFocused'
                        : 'text-newTextColor'
                    )}
                  >
                    <span
                      className={clsx(
                        'w-[22px] h-[22px] shrink-0 flex items-center justify-center',
                        !isActive && 'text-textItemBlur'
                      )}
                    >
                      {item.icon}
                    </span>
                    <span className="min-w-0 flex-1 flex items-baseline gap-[8px]">
                      <span className="truncate text-[14px] font-[500]">
                        {item.label}
                      </span>
                      {item.hint && (
                        <span
                          className={clsx(
                            'truncate text-[12px] mobile:hidden',
                            isActive ? 'opacity-80' : 'text-textItemBlur'
                          )}
                        >
                          {item.hint}
                        </span>
                      )}
                    </span>
                    {item.end}
                    {item.shortcut && (
                      <span className="mobile:hidden">
                        <Kbd>{item.shortcut}</Kbd>
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <div className="mobile:hidden flex items-center gap-[14px] h-[38px] px-[16px] border-t border-newBorder text-[12px] text-textItemBlur shrink-0">
          <span className="flex items-center gap-[6px]">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd>
            {t('to_navigate', 'to navigate')}
          </span>
          <span className="flex items-center gap-[6px]">
            <Kbd>↵</Kbd>
            {t('to_select', 'to select')}
          </span>
          <span className="flex items-center gap-[6px]">
            <Kbd>Esc</Kbd>
            {t('to_close', 'to close')}
          </span>
        </div>
      </div>
    </div>
  );
};
