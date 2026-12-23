'use client';

import React, {
  createContext,
  FC,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import clsx from 'clsx';
import useSWR from 'swr';
import copy from 'copy-to-clipboard';
import {
  CopilotChat,
  CopilotKitCSSProperties,
  Markdown,
  MessagesProps,
} from '@copilotkit/react-ui';
import { CopilotKit, useCopilotChatInternal } from '@copilotkit/react-core';
import { PdfTile } from '@gitroom/react/helpers/pdf.frame';
import { useVariables } from '@gitroom/react/helpers/variable.context';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { hasExtension } from '@gitroom/helpers/utils/has.extension';
import { makeId } from '@gitroom/nestjs-libraries/services/make.is';
import { useGreeting } from '@gitroom/frontend/components/layout/use.greeting';
import { useFailedPosts } from '@gitroom/frontend/components/launches/helpers/use.failed.posts';
import Spinner from '@gitroom/frontend/components/layout/loading';
import {
  AgentMedia,
  useAgentContext,
} from '@gitroom/frontend/components/agents/agent';
import { useThreads } from '@gitroom/frontend/components/agents/agent.chats';
import { Input } from '@gitroom/frontend/components/agents/agent.input';
import {
  AiServiceForm,
  useImagesSetup,
} from '@gitroom/frontend/components/settings/ai.settings.component';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { useUpdaterAccess } from '@gitroom/frontend/components/settings/updater.component';
import { ManualPosting } from '@gitroom/frontend/components/agents/agent.manual';
import {
  RunningContext,
  ToolCards,
  useOpenEditor,
} from '@gitroom/frontend/components/agents/agent.tools';

type ChatMessage = MessagesProps['messages'][number];

// failed posts older than this were seen already

// set once the user sent something: the loaded history is not put back anymore
const TouchedContext = createContext({ current: false });

export const AgentChat: FC = () => {
  const { threadId } = useAgentContext();
  const { data, isLoading } = useThreads();

  return (
    <div className="absolute inset-0 flex flex-col">
      <ChatHeader />
      {isLoading ? (
        <ChatLoading />
      ) : data?.configured === false ? (
        <NotConfigured />
      ) : (
        <Chat key={threadId} />
      )}
    </div>
  );
};

const ChatLoading: FC = () => (
  <div className="flex-1 flex items-center justify-center" aria-busy="true">
    <Spinner width={32} height={32} />
  </div>
);

// phones: the chats are behind a button
const ChatHeader: FC = () => {
  const t = useT();
  const { data } = useThreads();
  const { threadId, newChat, setChatsOpen } = useAgentContext();
  const button =
    'w-[40px] h-[40px] shrink-0 rounded-[10px] flex items-center justify-center text-textItemBlur hover:text-newTextColor hover:bg-boxHover';
  return (
    <div className="hidden mobile:flex shrink-0 items-center gap-[4px] h-[52px] px-[8px] border-b border-newBorder bg-newBgColorInner">
      <button
        type="button"
        onClick={() => setChatsOpen(true)}
        aria-label={t('agent_chats', 'Chats')}
        className={button}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 8v4l3 2M3.5 9a9 9 0 1 1-.4 4M3 4v5h5" />
        </svg>
      </button>
      <div className="flex-1 min-w-0 truncate text-center text-[14px] font-[600]">
        {data?.threads?.find((p) => p.id === threadId)?.title ||
          t('agent_new_chat', 'New chat')}
      </div>
      <button
        type="button"
        onClick={newChat}
        aria-label={t('agent_new_chat', 'New chat')}
        className={button}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6M18.4 3.6a2 2 0 0 1 2.8 2.8L13 14.5l-4 1 1-4 8.4-7.9Z" />
        </svg>
      </button>
    </div>
  );
};

const NotConfigured: FC = () => {
  const t = useT();
  const { data: access } = useUpdaterAccess();
  return (
    <>
      <div className="flex-1 min-h-0 overflow-y-auto flex">
        <div className="m-auto w-full max-w-[660px] p-[20px]">
          <div className="flex flex-col gap-[8px] p-[24px] mobile:p-[18px] rounded-[16px] bg-newBgColorInner border border-newBorder">
            <h2 className="font-heading text-[18px] leading-[24px] font-[600]">
              {t('agent_not_configured', 'The assistant is not set up yet')}
            </h2>
            <p className="text-[14px] leading-[21px] text-textItemBlur mb-[8px]">
              {access?.allowed
                ? t(
                    'agent_needs_service',
                    'It needs an AI service to answer: OpenAI, Claude, Gemini, OpenRouter or another one. You only do this once.'
                  )
                : t(
                    'agent_ask_admin_service',
                    'Ask the person who manages this server to choose an AI service in Settings → AI assistant.'
                  )}
            </p>
            {!!access?.allowed && <AiServiceForm />}
          </div>
        </div>
      </div>
      <Input disabled={true} inProgress={false} onSend={async () => ({} as any)} />
    </>
  );
};

const Chat: FC = () => {
  const { backendUrl } = useVariables();
  const { properties, threadId } = useAgentContext();
  const user = useUser();
  const touched = useRef(false);
  const touch = useCallback(() => {
    touched.current = true;
  }, []);
  const kitProperties = useMemo(
    () => ({ integrations: properties }),
    [properties]
  );

  return (
    <CopilotKit
      threadId={threadId}
      credentials="include"
      runtimeUrl={backendUrl + '/copilot/agent'}
      useSingleEndpoint={true}
      showDevConsole={false}
      agent="queueup"
      properties={kitProperties}
    >
      <ToolCards />
      {!user?.creativeOnly && <ManualPosting />}
      <TouchedContext.Provider value={touched}>
        <div
          style={
            {
              '--copilot-kit-primary-color': 'var(--new-btn-primary)',
              '--copilot-kit-contrast-color': '#ffffff',
              '--copilot-kit-background-color': 'var(--new-bgColor)',
              '--copilot-kit-input-background-color': 'var(--new-bgLineColor)',
              '--copilot-kit-secondary-color': 'var(--new-bgColorInner)',
              '--copilot-kit-secondary-contrast-color':
                'rgb(var(--new-textColor))',
              '--copilot-kit-separator-color': 'var(--new-border)',
              '--copilot-kit-muted-color': 'var(--new-textItemBlur)',
            } as CopilotKitCSSProperties
          }
          className="agent flex-1 min-h-0 flex flex-col"
        >
          <CopilotChat
            className="flex-1 min-h-0"
            Messages={Messages}
            Input={Input}
            onSubmitMessage={touch}
            onReloadMessages={touch}
          />
        </div>
      </TouchedContext.Provider>
    </CopilotKit>
  );
};

const useHistory = (id: string | null) => {
  const fetch = useFetch();
  const load = useCallback(async (path: string): Promise<ChatMessage[]> => {
    const response = await fetch(path);
    if (!response.ok) {
      throw new Error('Could not load the chat');
    }
    const { messages } = await response.json();
    return (messages || [])
      .filter((p: any) => p.role === 'user' || p.role === 'assistant')
      .map((p: any) => ({
        id: p.id || makeId(10),
        role: p.role,
        content:
          p.content?.content ||
          (p.content?.parts || [])
            .map((part: any) => (part.type === 'text' ? part.text : ''))
            .join(''),
      }))
      .filter((p: any) => p.content);
  }, []);
  return useSWR(id ? `/copilot/${id}/list` : null, load, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateOnMount: true,
  });
};

const countQuestions = (messages: { role: string }[]) =>
  messages.filter((p) => p.role === 'user').length;

// The conversation: a start screen, the messages, or the history on its way
const Messages: FC<MessagesProps> = ({
  messages,
  inProgress,
  onRegenerate,
  chatError,
}) => {
  const t = useT();
  const { threadId, isNew } = useAgentContext();
  // a chat that started here has no history to load
  const [startedHere] = useState(isNew);
  const { mutate: refreshThreads } = useThreads();
  const { setMessages, interrupt } = useCopilotChatInternal();
  const { data: history, isLoading, error } = useHistory(
    startedHere ? null : threadId
  );
  const touched = useContext(TouchedContext);
  const questions = countQuestions(messages);
  // the whole turn: a question, the tools and the answers to it
  const lastQuestion = messages.map((p) => p.role).lastIndexOf('user');

  // connecting to the thread empties its messages, after or before the history
  // is loaded. A thread that was answered by this server comes back by itself,
  // with the tool results.
  useEffect(() => {
    if (
      !touched.current &&
      history?.length &&
      questions < countQuestions(history)
    ) {
      setMessages(history as any);
    }
  }, [history, questions, setMessages]);

  // a new chat got its first message: it has an address from now on
  useEffect(() => {
    if (isNew && questions) {
      window.history.replaceState(null, '', `/agents/${threadId}`);
    }
  }, [isNew, !!questions, threadId]);

  // the list gets the new chat, and its title that is written a bit later
  const wasRunning = useRef(false);
  useEffect(() => {
    if (inProgress) {
      wasRunning.current = true;
      return;
    }
    if (!wasRunning.current || !touched.current) {
      return;
    }
    wasRunning.current = false;
    refreshThreads();
    const timeout = setTimeout(() => refreshThreads(), 5000);
    return () => clearTimeout(timeout);
  }, [inProgress]);

  // the error stays in the chat until something new happens in it
  const [failedAt, setFailedAt] = useState(-1);
  useEffect(() => {
    setFailedAt(chatError ? messages.length : -1);
  }, [chatError]);
  const failed =
    !!chatError && !inProgress && failedAt === messages.length && questions > 0;

  const { containerRef, atBottom, scrollToBottom } = useStickToBottom(questions);

  const last: any = messages[messages.length - 1];
  const waiting =
    inProgress &&
    !!questions &&
    (last?.role !== 'assistant' ||
      (!last.content && !last.toolCalls?.length));

  // the text of the last answer in a turn carries the buttons
  const hasButtons = (index: number) => {
    if (inProgress && index > lastQuestion) {
      return false;
    }
    const rest = messages.slice(index + 1);
    const end = rest.findIndex((p) => p.role === 'user');
    return !(end === -1 ? rest : rest.slice(0, end)).some(
      (p) => p.role === 'assistant' && p.content
    );
  };

  if (!questions) {
    return isLoading || (history?.length && !touched.current) ? (
      <ChatLoading />
    ) : error ? (
      <div className="flex-1 flex items-center justify-center p-[20px] text-center text-[14px] text-textItemBlur">
        {t(
          'agent_chat_error',
          'This chat could not be loaded. Refresh the page to try again.'
        )}
      </div>
    ) : (
      <StartScreen />
    );
  }

  return (
    <RunningContext.Provider value={inProgress}>
      <div className="relative flex-1 min-h-0">
        <div
          ref={containerRef}
          className="h-full overflow-y-auto overscroll-contain scrollbar scrollbar-thumb-newColColor scrollbar-track-transparent"
        >
          <div className="w-full max-w-[760px] mx-auto px-[20px] mobile:px-[12px] pt-[28px] mobile:pt-[18px] pb-[24px] flex flex-col gap-[14px]">
            {messages.map((message, index) =>
              message.role === 'user' ? (
                <UserMessage key={message.id} content={message.content} />
              ) : message.role === 'assistant' ? (
                <AssistantMessage
                  key={message.id}
                  message={message}
                  buttons={hasButtons(index)}
                  onRegenerate={
                    index > lastQuestion
                      ? () => onRegenerate?.(message.id)
                      : undefined
                  }
                />
              ) : null
            )}
            {interrupt}
            {waiting && (
              <div
                role="status"
                className="flex items-center gap-[8px] text-[14px] text-textItemBlur"
              >
                <Spinner
                  width={14}
                  height={14}
                  color="var(--new-textItemBlur)"
                />
                {t('agent_thinking', 'Thinking…')}
              </div>
            )}
            {failed && (
              <div
                role="alert"
                className="flex flex-wrap items-center gap-[12px] px-[14px] py-[12px] rounded-[12px] border border-red-500/30 bg-red-500/[0.06] text-[14px] leading-[20px]"
              >
                <span className="flex-1 min-w-[200px]">
                  {t(
                    'agent_answer_failed',
                    'Something went wrong and there is no answer. Please send your message again.'
                  )}
                </span>
              </div>
            )}
          </div>
        </div>
        {!atBottom && (
          <button
            type="button"
            onClick={scrollToBottom}
            aria-label={t('agent_latest', 'Go to the latest message')}
            className="absolute bottom-[10px] start-1/2 -translate-x-1/2 rtl:translate-x-1/2 w-[36px] h-[36px] rounded-full bg-newBgColorInner border border-newBorder shadow-menu flex items-center justify-center text-textItemBlur hover:text-newTextColor"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 5v14M5 12l7 7 7-7" />
            </svg>
          </button>
        )}
      </div>
    </RunningContext.Provider>
  );
};

// follows the answer while it is written, unless the user scrolled up
const useStickToBottom = (questions: number) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const [atBottom, setAtBottom] = useState(true);

  const scrollToBottom = useCallback(() => {
    stick.current = true;
    containerRef.current?.scrollTo({
      top: containerRef.current.scrollHeight,
    });
  }, []);

  // a question of the user always shows
  useEffect(() => {
    scrollToBottom();
  }, [questions]);

  const visible = questions > 0;
  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }
    let top = container.scrollTop;
    const onScroll = () => {
      const near =
        container.scrollHeight - container.scrollTop - container.clientHeight <
        60;
      // only the user scrolls up, the content just gets longer
      if (near || container.scrollTop < top) {
        stick.current = near;
      }
      top = container.scrollTop;
      setAtBottom(stick.current);
    };
    // the content grows with the text, the cards and their pictures
    const observer = new ResizeObserver(() => {
      if (stick.current) {
        container.scrollTop = container.scrollHeight;
      }
    });
    container.addEventListener('scroll', onScroll);
    observer.observe(container.firstElementChild!);
    return () => {
      container.removeEventListener('scroll', onScroll);
      observer.disconnect();
    };
  }, [visible]);

  return { containerRef, atBottom, scrollToBottom };
};

// the media and the channels travel inside of the text, see agent.input
const UserMessage: FC<{ content?: unknown }> = ({ content }) => {
  const { text, media } = useMemo(() => {
    const all =
      typeof content === 'string'
        ? content
        : ((content || []) as any[])
            .map((p) => (p.type === 'text' ? p.text : ''))
            .join('');
    const media: string[] = [];
    const text = all
      .replace(/\[--integrations--\][\s\S]*?\[--integrations--\]/g, '')
      .replace(/\[--Media--\]([\s\S]*?)\[--Media--\]/g, (match, list) => {
        for (const [, path] of list.matchAll(
          /(?:Image|Video|PDF): (https?:\/\/\S+)/g
        )) {
          media.push(path);
        }
        return '';
      })
      .trim();
    return { text, media };
  }, [content]);

  return (
    <div className="self-end max-w-[85%] flex flex-col items-end gap-[8px] mt-[12px] first:mt-0">
      {!!media.length && (
        <div className="flex flex-wrap justify-end gap-[8px]">
          {media.map((path) =>
            hasExtension(path, 'mp4') ? (
              <video
                key={path}
                controls
                src={path}
                className="w-[180px] max-h-[220px] rounded-[12px] bg-black"
              />
            ) : hasExtension(path, 'pdf') ? (
              <a
                key={path}
                href={path}
                target="_blank"
                rel="noopener noreferrer"
                className="w-[100px] h-[100px]"
              >
                <PdfTile className="rounded-[12px]" />
              </a>
            ) : (
              <img
                key={path}
                src={path}
                alt=""
                className="h-[140px] max-w-[220px] object-cover rounded-[12px] border border-newBorder"
              />
            )
          )}
        </div>
      )}
      {!!text && (
        <div className="px-[14px] py-[9px] rounded-[16px] rounded-ee-[4px] bg-btnPrimary text-white text-[15px] leading-[22px] whitespace-pre-wrap break-words max-w-full">
          {text}
        </div>
      )}
    </div>
  );
};

// the text of an answer, as the editor takes it
const toPost = (content: string) => {
  const image: AgentMedia[] = [];
  const text = content
    .replace(/!\[[^\]]*\]\((https?:\/\/[^\s)]+)[^)]*\)/g, (match, path) => {
      image.push({ id: makeId(10), path });
      return '';
    })
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (match, label, link) =>
      label === link ? link : `${label} ${link}`
    )
    .trim();

  if (/<p[\s>]/i.test(text)) {
    return { content: text, image };
  }

  return {
    image,
    content: text
      .replace(/^\s*```.*$/gm, '')
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/^>\s?/gm, '')
      .replace(/^\s*[-*]\s+/gm, '• ')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .trim()
      .split(/\n/)
      .map((line) => `<p>${line}</p>`)
      .join(''),
  };
};

const MessageButton: FC<{
  label: string;
  onClick: () => void;
  children: ReactNode;
  text?: boolean;
}> = ({ label, onClick, children, text }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    {...(!text && {
      'data-tooltip-id': 'tooltip',
      'data-tooltip-content': label,
    })}
    className={clsx(
      'h-[30px] rounded-[8px] flex items-center justify-center gap-[6px] text-[13px] font-[500] text-textItemBlur hover:text-newTextColor hover:bg-boxHover transition-colors',
      text ? 'px-[10px]' : 'w-[30px]'
    )}
  >
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
    {text && label}
  </button>
);

const AssistantMessage: FC<{
  message: any;
  buttons: boolean;
  onRegenerate?: () => void;
}> = ({ message, buttons, onRegenerate }) => {
  const t = useT();
  const user = useUser();
  const openEditor = useOpenEditor();
  const [copied, setCopied] = useState(false);
  const content: string = message.content || '';

  return (
    <div className="flex flex-col gap-[10px] min-w-0 empty:hidden">
      {!!content && (
        <div className="min-w-0">
          <Markdown content={content} />
          {buttons && (
            <div className="flex items-center gap-[2px] mt-[6px] -ms-[7px]">
              <MessageButton
                label={copied ? t('copied', 'Copied') : t('copy', 'Copy')}
                onClick={() => {
                  copy(content);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
              >
                {copied ? (
                  <path d="M5 12l5 5L20 7" />
                ) : (
                  <path d="M9 9h9a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2ZM4 15V5a2 2 0 0 1 2-2h9" />
                )}
              </MessageButton>
              {onRegenerate && (
                <MessageButton
                  label={t('agent_regenerate', 'Try again')}
                  onClick={onRegenerate}
                >
                  <path d="M20 5v5h-5M4 19v-5h5M19.4 10A8 8 0 0 0 5.6 7.6M4.6 14a8 8 0 0 0 13.8 2.4" />
                </MessageButton>
              )}
              {!user?.creativeOnly && (
                <MessageButton
                  text={true}
                  label={t('create_new_post', 'Create Post')}
                  onClick={() => openEditor(toPost(content))}
                >
                  <path d="M12 20h8M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4L16.5 3.5Z" />
                </MessageButton>
              )}
            </div>
          )}
        </div>
      )}
      {message.generativeUI?.()}
    </div>
  );
};

interface StartCard {
  title: string;
  text: string;
  icon: ReactNode;
  warning?: boolean;
  // needs a service that makes images
  image?: boolean;
  send?: string;
  fill?: string;
}

const StartScreen: FC = () =>
  useUser()?.creativeOnly ? <CreativeStart /> : <ManagerStart />;

// graphic designers and content creators: their creatives, nothing is posted
const CreativeStart: FC = () => {
  const t = useT();
  return (
    <StartCards
      text={t(
        'agent_start_creative_text',
        'I can go through your briefs, write captions, make images and send them for review. What do you need?'
      )}
      cards={[
        {
          title: t('agent_start_todo', 'What should I make?'),
          text: t('agent_start_todo_text', 'Your briefs, the first due on top'),
          icon: (
            <path d="M9 5h11M9 12h11M9 19h11M4 5h.01M4 12h.01M4 19h.01" />
          ),
          send: t(
            'agent_start_todo_message',
            'Which creatives do I still have to make? List them by due date with a short summary of each brief.'
          ),
        },
        {
          title: t('agent_start_changes', 'What has to change?'),
          text: t('agent_start_changes_text', 'The notes of your manager'),
          icon: (
            <path d="M20 5v5h-5M4 19v-5h5M19.4 10A8 8 0 0 0 5.6 7.6M4.6 14a8 8 0 0 0 13.8 2.4" />
          ),
          send: t(
            'agent_start_changes_message',
            'Which of my creatives need changes? Show the open notes of each one and tell me what to do.'
          ),
        },
        {
          title: t('agent_start_caption', 'Write a caption'),
          text: t('agent_start_caption_text', 'Tell me the topic, I write it'),
          icon: (
            <path d="M12 20h8M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4L16.5 3.5Z" />
          ),
          fill: t('agent_start_caption_message', 'Write a caption about '),
        },
        {
          title: t('agent_start_image', 'Make an image'),
          image: true,
          text: t('agent_start_creative_image_text', 'Describe what you see'),
          icon: (
            <path d="M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM4 16l5-5 5 5 2-2 4 4M15 9h.01" />
          ),
          fill: t('agent_start_image_message', 'Make an image of '),
        },
      ]}
    />
  );
};

const ManagerStart: FC = () => {
  const t = useT();
  const { properties } = useAgentContext();
  const failed = useFailedPosts().data?.length;

  const cards: StartCard[] = [
    ...(failed
      ? [
          {
            title: t('agent_start_failed', 'Fix failed posts'),
            text:
              failed === 1
                ? t('agent_start_failed_one', '1 post was not published')
                : t(
                    'agent_start_failed_text',
                    '{{count}} posts were not published',
                    { count: failed }
                  ),
            warning: true,
            icon: <path d="M12 8v5M12 16.5h.01M12 3 2.5 20h19L12 3Z" />,
            send: t(
              'agent_start_failed_message',
              'Some of my posts from the last two weeks failed. List them, tell me in simple words why each one failed and how to fix it.'
            ),
          },
        ]
      : []),
    {
      title: t('agent_start_plan', 'Plan a week of posts'),
      text: t('agent_start_plan_text', 'Ideas with dates and texts'),
      icon: (
        <path d="M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1ZM4 10h16M8 3v4M16 3v4M8 14h2M14 14h2" />
      ),
      send: properties.length
        ? t(
            'agent_start_plan_message',
            'Plan a week of posts for my selected channels. Ask me what they should be about first, then suggest a date, a time and a text for each post.'
          )
        : t(
            'agent_start_plan_message_channels',
            'Plan a week of posts. Ask me which channels to use and what the posts should be about first, then suggest a date, a time and a text for each post.'
          ),
    },
    {
      title: t('agent_start_write', 'Write a post'),
      text: t('agent_start_write_text', 'Tell me the topic, I write it'),
      icon: (
        <path d="M12 20h8M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4L16.5 3.5Z" />
      ),
      fill: t('agent_start_write_message', 'Write a post about '),
    },
    {
      title: t('agent_start_scheduled', 'What is scheduled?'),
      text: t('agent_start_scheduled_text', 'All posts of this week'),
      icon: <path d="M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z" />,
      send: t(
        'agent_start_scheduled_message',
        'What is scheduled this week? Tell me if there are days without a post.'
      ),
    },
    {
      title: t('agent_start_performance', 'How did my posts do?'),
      text: t('agent_start_performance_text', 'The numbers of the last 7 days'),
      icon: <path d="M4 4v16h16M8 15l4-4 3 3 5-6" />,
      send: t(
        'agent_start_performance_message',
        'How did my channels and posts do in the last 7 days? Show the numbers and tell me what worked best.'
      ),
    },
    {
      title: t('agent_start_creatives', 'Brief my designers'),
      text: t('agent_start_creatives_text', 'Paste a content calendar'),
      icon: (
        <path d="M9 5h11M9 12h11M9 19h11M4 5h.01M4 12h.01M4 19h.01" />
      ),
      fill: t(
        'agent_start_creatives_message',
        'Request the creatives for this content calendar from my designers and content creators:\n'
      ),
    },
    {
      title: t('agent_start_image', 'Make an image'),
      image: true,
      text: t('agent_start_image_text', 'Describe it, use it in a post'),
      icon: (
        <path d="M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM4 16l5-5 5 5 2-2 4 4M15 9h.01" />
      ),
      fill: t('agent_start_image_message', 'Make an image of '),
    },
  ];

  return (
    <StartCards
      text={t(
        'agent_start_text',
        'I can write, plan and schedule your posts. What do you need?'
      )}
      cards={cards}
    />
  );
};

const StartCards: FC<{ text: string; cards: StartCard[] }> = ({
  text,
  cards,
}) => {
  const { composer } = useAgentContext();
  const { data: chats } = useThreads();
  const setUpImages = useImagesSetup();
  const greeting = useGreeting();

  return (
    <div className="flex-1 min-h-0 overflow-y-auto flex">
      <div className="m-auto w-full max-w-[760px] px-[20px] mobile:px-[12px] py-[24px] flex flex-col gap-[24px] mobile:gap-[18px]">
        <div className="flex flex-col gap-[6px]">
          <h1 className="font-heading text-[28px] leading-[34px] mobile:text-[23px] mobile:leading-[29px] font-[650]">
            {greeting}
          </h1>
          <p className="text-[15px] leading-[22px] text-textItemBlur">
            {text}
          </p>
        </div>
        <div
          className={clsx(
            'grid mobile:grid-cols-2 gap-[12px] mobile:gap-[8px]',
            cards.length === 4 ? 'grid-cols-2' : 'grid-cols-3'
          )}
        >
          {cards.map((card) => (
            <button
              key={card.title}
              type="button"
              onClick={() =>
                card.image && chats?.images === false
                  ? setUpImages()
                  : card.send
                  ? composer.current?.send(card.send)
                  : composer.current?.fill(card.fill || '')
              }
              className="flex flex-col gap-[12px] p-[16px] mobile:p-[12px] rounded-[14px] border border-newBorder bg-newBgColorInner text-start hover:bg-boxHover transition-colors"
            >
              <span
                className={clsx(
                  'w-[34px] h-[34px] rounded-[10px] flex items-center justify-center',
                  card.warning
                    ? 'bg-red-500/10 text-red-500'
                    : 'bg-boxFocused text-textItemFocused'
                )}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  {card.icon}
                </svg>
              </span>
              <span className="flex flex-col gap-[3px]">
                <span className="text-[14px] leading-[18px] font-[600]">
                  {card.title}
                </span>
                <span className="text-[13px] leading-[18px] text-textItemBlur">
                  {card.text}
                </span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
