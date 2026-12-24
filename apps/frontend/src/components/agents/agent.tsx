'use client';

import React, {
  createContext,
  FC,
  MutableRefObject,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { v4 as uuidv4 } from 'uuid';
import { useIntegrationList } from '@gitroom/frontend/components/launches/helpers/use.integration.list';
import { Integrations } from '@gitroom/frontend/components/launches/calendar.context';
import { AgentChats } from '@gitroom/frontend/components/agents/agent.chats';

const STORAGE_KEY = 'agentChannels';

export interface AgentMedia {
  id: string;
  path: string;
}

// what the start screen and the result cards can do with the message box
export interface AgentComposer {
  send: (text: string) => void;
  fill: (text: string) => void;
  attach: (media: AgentMedia) => void;
}

// a channel that can't publish can't be picked for a post either
export const isUsable = (integration: Integrations) =>
  !integration.disabled && !integration.inBetweenSteps;

export const AgentContext = createContext({
  // every channel, and the ones picked for this chat
  integrations: [] as Integrations[],
  properties: [] as Integrations[],
  setChannels: (ids: string[], selected: boolean) => {},
  // the open chat, a new one has its id before the first message
  threadId: '',
  isNew: true,
  newChat: () => {},
  chatsOpen: false,
  setChatsOpen: (open: boolean) => {},
  composer: { current: null } as MutableRefObject<AgentComposer | null>,
});
export const useAgentContext = () => useContext(AgentContext);

export const Agent: FC<{ children: ReactNode }> = ({ children }) => {
  // not useParams: the address of a new chat changes without a navigation
  const id = usePathname().split('/')[2] || 'new';
  const router = useRouter();
  const { data } = useIntegrationList();
  const [selected, setSelected] = useState<string[]>([]);
  const [draft, setDraft] = useState(() => uuidv4());
  const draftUsed = useRef(false);
  const [chatsOpen, setChatsOpen] = useState(false);
  const composer = useRef<AgentComposer | null>(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      if (Array.isArray(saved)) {
        setSelected(saved);
      }
    } catch (err) {}
  }, []);

  useEffect(() => {
    setChatsOpen(false);
    if (id === draft) {
      draftUsed.current = true;
    }
    // back on "new" from the menu, the last new chat is an old one by now
    if (id === 'new' && draftUsed.current) {
      draftUsed.current = false;
      setDraft(uuidv4());
    }
  }, [id, draft]);

  const integrations: Integrations[] = useMemo(() => data || [], [data]);
  const properties = useMemo(
    () => integrations.filter((p) => selected.includes(p.id) && isUsable(p)),
    [integrations, selected]
  );

  const setChannels = useCallback(
    (ids: string[], add: boolean) => {
      const others = selected.filter((p) => !ids.includes(p));
      const list = add ? [...others, ...ids] : others;
      setSelected(list);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
      } catch (err) {}
    },
    [selected]
  );

  const newChat = useCallback(() => {
    draftUsed.current = false;
    setDraft(uuidv4());
    setChatsOpen(false);
    router.push('/agents/new');
  }, [router]);

  const value = useMemo(
    () => ({
      integrations,
      properties,
      setChannels,
      threadId: id === 'new' ? draft : id,
      isNew: id === 'new',
      newChat,
      chatsOpen,
      setChatsOpen,
      composer,
    }),
    [integrations, properties, setChannels, id, draft, newChat, chatsOpen]
  );

  return (
    <AgentContext.Provider value={value}>
      <AgentChats />
      {/* phones: the full height of the screen, over the space under the page */}
      <div className="bg-newBgColor relative flex flex-1 min-w-0 mobile:flex-none mobile:h-[calc(100dvh-125px-env(safe-area-inset-bottom))] mobile:-mb-[calc(76px+env(safe-area-inset-bottom))] mobile:z-[1]">
        {children}
      </div>
    </AgentContext.Provider>
  );
};
