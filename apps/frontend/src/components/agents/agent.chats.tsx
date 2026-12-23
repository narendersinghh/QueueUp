'use client';

import React, { FC, useCallback, useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import useSWR from 'swr';
import { groupBy } from 'lodash';
import { useRouter } from 'next/navigation';
import { useClickOutside } from '@mantine/hooks';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { deleteDialog } from '@gitroom/react/helpers/delete.dialog';
import { newDayjs } from '@gitroom/frontend/components/layout/set.timezone';
import { useAgentContext } from '@gitroom/frontend/components/agents/agent';
import {
  CloseIcon,
  PencilIcon,
  PlusIcon,
  TrashIcon,
} from '@gitroom/frontend/components/ui/icons';

interface Thread {
  id: string;
  title?: string;
  updatedAt: string;
}

const PAGE = 40;

export const useThreads = () => {
  const fetch = useFetch();
  const load = useCallback(async (path: string) => {
    const response = await fetch(path);
    if (!response.ok) {
      throw new Error('Could not load the chats');
    }
    return (await response.json()) as {
      threads: Thread[];
      configured?: boolean;
      images?: boolean;
    };
  }, []);
  return useSWR('/copilot/list', load);
};

const ThreadRow: FC<{ thread: Thread }> = ({ thread }) => {
  const t = useT();
  const fetch = useFetch();
  const router = useRouter();
  const toaster = useToaster();
  const { mutate } = useThreads();
  const { threadId, newChat, setChatsOpen } = useAgentContext();
  const [menu, setMenu] = useState(false);
  const [title, setTitle] = useState<string | null>(null);
  const ref = useClickOutside(() => setMenu(false));
  const active = thread.id === threadId;
  const name = thread.title || t('agent_untitled_chat', 'Untitled chat');

  useEffect(() => {
    if (!menu) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [menu]);

  const update = useCallback(
    (change: (threads: Thread[]) => Thread[]) =>
      mutate(
        (data) => data && { ...data, threads: change(data.threads || []) },
        false
      ),
    [mutate]
  );

  const failed = useCallback(() => {
    toaster.show(
      t('agent_chat_not_saved', 'That did not work, please try again'),
      'warning'
    );
    mutate();
  }, [mutate, t]);

  const rename = useCallback(async () => {
    const value = (title || '').trim();
    setTitle(null);
    if (!value || value === thread.title) {
      return;
    }
    update((threads) =>
      threads.map((p) => (p.id === thread.id ? { ...p, title: value } : p))
    );
    const { ok } = await fetch(`/copilot/${thread.id}`, {
      method: 'PUT',
      body: JSON.stringify({ title: value }),
    });
    if (!ok) {
      failed();
    }
  }, [title, thread, update, failed]);

  const remove = useCallback(async () => {
    setMenu(false);
    if (
      !(await deleteDialog(
        t(
          'agent_delete_chat_text',
          'This chat will be deleted. The posts made in it stay in your calendar.'
        ),
        t('delete', 'Delete'),
        t('agent_delete_chat', 'Delete this chat?'),
        t('cancel', 'Cancel'),
        true
      ))
    ) {
      return;
    }
    const { ok } = await fetch(`/copilot/${thread.id}`, { method: 'DELETE' });
    if (!ok) {
      failed();
      return;
    }
    update((threads) => threads.filter((p) => p.id !== thread.id));
    if (active) {
      newChat();
    }
  }, [thread, active, newChat, update, failed, t]);

  if (title !== null) {
    return (
      <input
        autoFocus
        value={title}
        maxLength={120}
        aria-label={t('agent_rename_chat', 'Chat name')}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={rename}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.currentTarget.blur();
          }
          if (e.key === 'Escape') {
            setTitle(null);
          }
        }}
        className="h-[36px] shrink-0 px-[10px] rounded-[8px] bg-newBgColor border border-btnPrimary text-[14px] text-newTextColor outline-none"
      />
    );
  }

  return (
    <div
      ref={ref}
      className={clsx(
        'group/thread relative flex items-center rounded-[8px] shrink-0 transition-colors',
        active ? 'bg-boxFocused text-textItemFocused' : 'hover:bg-boxHover',
        menu && 'z-[10]'
      )}
    >
      <button
        type="button"
        title={name}
        aria-current={active ? 'page' : undefined}
        onClick={() => {
          setChatsOpen(false);
          if (!active) {
            router.push(`/agents/${thread.id}`);
          }
        }}
        className={clsx(
          'flex-1 min-w-0 h-[36px] mobile:h-[42px] ps-[10px] pe-[4px] text-start text-[14px] truncate rounded-[8px]',
          active && 'font-[500]'
        )}
      >
        {name}
      </button>
      <button
        type="button"
        aria-label={t('more_actions', 'More actions')}
        aria-haspopup="menu"
        aria-expanded={menu}
        onClick={() => setMenu(!menu)}
        className={clsx(
          'shrink-0 w-[28px] h-[28px] me-[4px] rounded-[6px] flex items-center justify-center text-textItemBlur hover:text-newTextColor transition-opacity focus-visible:opacity-100 mobile:opacity-100',
          menu ? 'opacity-100' : 'opacity-0 group-hover/thread:opacity-100'
        )}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="5" cy="12" r="1.9" />
          <circle cx="12" cy="12" r="1.9" />
          <circle cx="19" cy="12" r="1.9" />
        </svg>
      </button>
      {menu && (
        <div
          role="menu"
          className="absolute end-[4px] top-[calc(100%+2px)] w-[160px] p-[5px] flex flex-col rounded-[10px] bg-newBgColorInner border border-newBorder shadow-menu text-newTextColor"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenu(false);
              setTitle(thread.title || '');
            }}
            className="flex items-center gap-[10px] h-[34px] px-[8px] rounded-[7px] text-[13px] font-[500] hover:bg-boxHover"
          >
            <PencilIcon size={15} className="text-textItemBlur" />
            {t('rename', 'Rename')}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={remove}
            className="flex items-center gap-[10px] h-[34px] px-[8px] rounded-[7px] text-[13px] font-[500] text-red-500 hover:bg-red-500/10"
          >
            <TrashIcon size={15} />
            {t('delete', 'Delete')}
          </button>
        </div>
      )}
    </div>
  );
};

export const AgentChats: FC = () => {
  const t = useT();
  const { data, isLoading, error } = useThreads();
  const { newChat, chatsOpen, setChatsOpen } = useAgentContext();
  const [search, setSearch] = useState('');
  const [shown, setShown] = useState(PAGE);

  const { groups, total } = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = (data?.threads || []).filter(
      (p) => !query || (p.title || '').toLowerCase().includes(query)
    );
    const today = newDayjs().startOf('day');
    const grouped = groupBy(list.slice(0, shown), (p) => {
      const days = today.diff(newDayjs(p.updatedAt).startOf('day'), 'day');
      return days <= 0 ? 0 : days === 1 ? 1 : days <= 7 ? 2 : 3;
    });
    return {
      total: list.length,
      groups: [
        { label: t('today', 'Today'), threads: grouped[0] },
        { label: t('yesterday', 'Yesterday'), threads: grouped[1] },
        { label: t('previous_7_days', 'Previous 7 days'), threads: grouped[2] },
        { label: t('older', 'Older'), threads: grouped[3] },
      ].filter((p) => p.threads?.length),
    };
  }, [data, search, shown, t]);

  return (
    <>
      {chatsOpen && (
        <div
          className="hidden mobile:block fixed inset-0 bg-newBackdrop opacity-60 z-[149]"
          onClick={() => setChatsOpen(false)}
        />
      )}
      <aside
        aria-label={t('agent_chats', 'Chats')}
        className={clsx(
          'mix-dark text-newTextColor bg-newBgColorInner flex flex-col shrink-0 relative w-[260px]',
          chatsOpen
            ? 'mobile:fixed mobile:inset-y-0 mobile:start-0 mobile:z-[150] mobile:w-[300px] mobile:max-w-[85vw]'
            : 'mobile:hidden'
        )}
      >
        <div className="absolute inset-0 flex flex-col">
          <div className="flex flex-col gap-[10px] p-[14px] pb-[10px]">
            <div className="hidden mobile:flex items-center h-[32px]">
              <h2 className="flex-1 font-heading text-[16px] font-[600]">
                {t('agent_chats', 'Chats')}
              </h2>
              <button
                type="button"
                aria-label={t('close', 'Close')}
                onClick={() => setChatsOpen(false)}
                className="w-[32px] h-[32px] rounded-[8px] flex items-center justify-center text-textItemBlur hover:text-newTextColor hover:bg-boxHover"
              >
                <CloseIcon />
              </button>
            </div>
            <button
              type="button"
              onClick={newChat}
              className="h-[40px] px-[14px] rounded-[10px] bg-btnPrimary text-white text-[14px] font-[600] flex items-center justify-center gap-[8px] hover:brightness-[1.15] transition-[filter]"
            >
              <PlusIcon size={16} />
              {t('agent_new_chat', 'New chat')}
            </button>
            {(data?.threads?.length || 0) > 5 && (
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('agent_search_chats', 'Search chats')}
                aria-label={t('agent_search_chats', 'Search chats')}
                className="h-[36px] px-[12px] rounded-[10px] bg-newBgColor border border-newBorder text-[13px] placeholder:text-textItemBlur outline-none focus:border-btnPrimary"
              />
            )}
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto px-[8px] pb-[84px] flex flex-col gap-[14px] scrollbar scrollbar-thumb-newColColor scrollbar-track-transparent">
            {isLoading &&
              [70, 50, 80, 60].map((width) => (
                <div
                  key={width}
                  style={{ width: `${width}%` }}
                  className="h-[12px] mx-[10px] mt-[6px] shrink-0 rounded-[4px] bg-newBgLineColor animate-pulse"
                />
              ))}
            {groups.map((group) => (
              <div key={group.label} className="flex flex-col gap-[2px]">
                <div className="px-[10px] pb-[4px] text-[12px] font-[500] text-textItemBlur">
                  {group.label}
                </div>
                {group.threads.map((thread) => (
                  <ThreadRow key={thread.id} thread={thread} />
                ))}
              </div>
            ))}
            {!isLoading && !groups.length && (
              <div className="px-[10px] text-[13px] leading-[19px] text-textItemBlur">
                {error
                  ? t('agent_chats_error', 'Your chats could not be loaded.')
                  : search
                  ? t('agent_no_chats_found', 'No chats found')
                  : t('agent_no_chats', 'Your chats will show up here.')}
              </div>
            )}
            {total > shown && (
              <button
                type="button"
                onClick={() => setShown(shown + PAGE)}
                className="h-[36px] shrink-0 rounded-[8px] text-[13px] font-[500] text-textItemBlur hover:bg-boxHover hover:text-newTextColor"
              >
                {t('show_more', 'Show more')}
              </button>
            )}
          </div>
        </div>
      </aside>
    </>
  );
};
