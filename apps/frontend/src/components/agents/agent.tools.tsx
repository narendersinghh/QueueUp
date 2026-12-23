'use client';

import React, {
  FC,
  memo,
  ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
  createContext,
} from 'react';
import clsx from 'clsx';
import dayjs from 'dayjs';
import Link from 'next/link';
import { useCopilotAction } from '@copilotkit/react-core';
import { MediaImage } from '@gitroom/react/helpers/media.image';
import { PdfTile } from '@gitroom/react/helpers/pdf.frame';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { hasExtension } from '@gitroom/helpers/utils/has.extension';
import { stripHtmlValidation } from '@gitroom/helpers/utils/strip.html.validation';
import { makeId } from '@gitroom/nestjs-libraries/services/make.is';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import Spinner from '@gitroom/frontend/components/layout/loading';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import { useThreads } from '@gitroom/frontend/components/agents/agent.chats';
import { useImagesSetup } from '@gitroom/frontend/components/settings/ai.settings.component';
import {
  fromUtc,
  newDayjs,
} from '@gitroom/frontend/components/layout/set.timezone';
import { AddEditModal } from '@gitroom/frontend/components/new-launch/add.edit.modal.client';
import { isUSCitizen } from '@gitroom/frontend/components/launches/helpers/isuscitizen.utils';
import {
  AnalyticsMetric,
  MetricTile,
} from '@gitroom/frontend/components/platform-analytics/analytics.metric';
import {
  AgentMedia,
  isUsable,
  useAgentContext,
} from '@gitroom/frontend/components/agents/agent';
import {
  ChannelPicture,
  CheckBox,
} from '@gitroom/frontend/components/agents/agent.channels';

// whether an answer is being written: a tool without a result was stopped
export const RunningContext = createContext(false);

export interface ToolProps {
  name: string;
  args: any;
  status: string;
  result?: any;
}

export const postText = (content?: string) =>
  stripHtmlValidation(
    'none',
    (content || '').replace(/<\/p>\s*<p/g, '</p>\n<p'),
    false,
    true,
    false
  ).trim();

export const postDate = (date?: string) => {
  const value = date && dayjs.utc(date).isValid() ? fromUtc(date) : null;
  if (!value) {
    return '';
  }
  return value.format(isUSCitizen() ? 'ddd, MMM D, h:mm A' : 'ddd D MMM, HH:mm');
};

// opens the post editor on the next free slot, with the picked channels
export const useOpenEditor = () => {
  const fetch = useFetch();
  const modals = useModals();
  const { integrations, properties } = useAgentContext();

  return useCallback(
    async (post: { content?: string; image?: AgentMedia[] }) => {
      const { date } = await (await fetch('/posts/find-slot')).json();
      modals.openModal({
        id: 'add-edit-modal',
        closeOnClickOutside: false,
        removeLayout: true,
        closeOnEscape: false,
        withCloseButton: false,
        askClose: true,
        fullScreen: true,
        classNames: {
          modal: 'w-[100%] max-w-[1400px] text-textColor',
        },
        children: (
          <AddEditModal
            allIntegrations={integrations.map((p) => ({ ...p }))}
            integrations={integrations}
            selectedChannels={properties.map((p) => p.id)}
            onlyValues={[
              { content: post.content || '', id: makeId(10), image: post.image },
            ]}
            date={date ? fromUtc(date) : newDayjs()}
            reopenModal={() => {}}
            mutate={() => {}}
          />
        ),
        size: '80%',
        title: ``,
      });
    },
    [integrations, properties]
  );
};

// the output of a tool, some of them arrive as a string
const parse = (result: any): any => {
  if (typeof result !== 'string') {
    return result;
  }
  try {
    return parse(JSON.parse(result));
  } catch (err) {
    return undefined;
  }
};

const errorOf = (data: any): string => {
  const error = data?.output?.errors || data?.error || data?.errors;
  if (!error) {
    return '';
  }
  return typeof error === 'string' ? error : data?.message || ' ';
};

export const ToolCard: FC<{
  title: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
}> = ({ title, action, children }) => (
  <div className="w-full rounded-[14px] bg-newBgColorInner border border-newBorder overflow-hidden">
    <div className="flex items-center gap-[10px] min-h-[44px] px-[14px] py-[8px]">
      <div className="flex-1 min-w-0 text-[14px] font-[600]">{title}</div>
      {action}
    </div>
    {children}
  </div>
);

const textButton =
  'shrink-0 h-[30px] px-[10px] rounded-[8px] flex items-center text-[13px] font-[500] text-newTableTextFocused hover:bg-boxHover transition-colors';

export const smallButton =
  'h-[34px] px-[12px] rounded-[9px] border border-newBorder bg-btnSimple text-newTextColor text-[13px] font-[500] flex items-center justify-center hover:bg-boxHover transition-colors';

// "Reading your posts..." and a tick once it is done
export const ToolLine: FC<{
  running: string;
  done: string;
  finished: boolean;
  error?: string;
}> = ({ running, done, finished, error }) => {
  const t = useT();
  const active = useContext(RunningContext);
  const stopped = !finished && !active;

  return (
    <div
      role="status"
      className="flex items-start gap-[8px] text-[13px] leading-[20px] text-textItemBlur"
    >
      <span className="w-[16px] h-[20px] shrink-0 flex items-center justify-center">
        {!finished && !stopped ? (
          <Spinner width={14} height={14} color="var(--new-textItemBlur)" />
        ) : (
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={
              error ? 'text-red-500' : stopped ? undefined : 'text-emerald-500'
            }
            aria-hidden="true"
          >
            <path
              d={
                error
                  ? 'M12 8v5M12 16.5h.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z'
                  : stopped
                  ? 'M6 12h12'
                  : 'M5 12l5 5L20 7'
              }
            />
          </svg>
        )}
      </span>
      <span className="min-w-0 break-words">
        {error
          ? error.trim() || t('agent_tool_failed', 'This step did not work')
          : stopped
          ? t('agent_tool_stopped', 'Stopped')
          : finished
          ? done
          : running}
      </span>
    </div>
  );
};

// what every tool does, in the words of the user
const useToolLabels = () => {
  const t = useT();
  return useMemo(
    (): Record<string, [string, string]> => ({
      integrationList: [
        t('agent_reading_channels', 'Reading your channels…'),
        t('agent_read_channels', 'Read your channels'),
      ],
      groupList: [
        t('agent_reading_clients', 'Reading your clients…'),
        t('agent_read_clients', 'Read your clients'),
      ],
      creativeTeamTool: [
        t('agent_reading_creative_team', 'Reading your creative team…'),
        t('agent_read_creative_team', 'Read your creative team'),
      ],
      creativeListTool: [
        t('agent_reading_creatives', 'Reading your creatives…'),
        t('agent_read_creatives', 'Read your creatives'),
      ],
      creativeClientsTool: [
        t('agent_reading_clients', 'Reading your clients…'),
        t('agent_read_clients', 'Read your clients'),
      ],
      creativeSubmitTool: [
        t('agent_submitting_creative', 'Sending it for review…'),
        t('agent_submitted_creative', 'Sent for review'),
      ],
      creativeRequestTool: [
        t('agent_requesting_creatives', 'Sending the requests…'),
        t('agent_requested_creatives', 'Sent the requests'),
      ],
      integrationConnectTool: [
        t('agent_creating_connect_link', 'Preparing a link to connect…'),
        t('agent_created_connect_link', 'Prepared a link to connect'),
      ],
      integrationSchema: [
        t('agent_reading_rules', 'Checking what the channel allows…'),
        t('agent_read_rules', 'Checked what the channel allows'),
      ],
      triggerTool: [
        t('agent_asking_channel', 'Looking it up on the channel…'),
        t('agent_asked_channel', 'Looked it up on the channel'),
      ],
      integrationSchedulePostTool: [
        t('agent_scheduling', 'Adding it to your calendar…'),
        t('agent_scheduled', 'Added to your calendar'),
      ],
      postsListTool: [
        t('agent_reading_posts', 'Reading your posts…'),
        t('agent_read_posts', 'Read your posts'),
      ],
      postSettingsTool: [
        t('agent_changing_settings', 'Changing the post settings…'),
        t('agent_changed_settings', 'Changed the post settings'),
      ],
      postAttachmentsTool: [
        t('agent_changing_media', 'Changing the media of the post…'),
        t('agent_changed_media', 'Changed the media of the post'),
      ],
      deletePostTool: [
        t('agent_deleting_post', 'Deleting the post…'),
        t('agent_deleted_post', 'Deleted the post'),
      ],
      integrationAnalyticsTool: [
        t('agent_reading_numbers', 'Reading the numbers…'),
        t('agent_read_numbers', 'Read the numbers'),
      ],
      postAnalyticsTool: [
        t('agent_reading_numbers', 'Reading the numbers…'),
        t('agent_read_numbers', 'Read the numbers'),
      ],
      generateVideoOptions: [
        t('agent_reading_video_options', 'Looking at the video options…'),
        t('agent_read_video_options', 'Looked at the video options'),
      ],
      videoFunctionTool: [
        t('agent_reading_video_options', 'Looking at the video options…'),
        t('agent_read_video_options', 'Looked at the video options'),
      ],
      generateVideoTool: [
        t('agent_starting_video', 'Starting your video…'),
        t('agent_started_video', 'Your video is being made'),
      ],
      videoStatusTool: [
        t('agent_checking_video', 'Checking your video…'),
        t('agent_checked_video', 'Your video is still being made'),
      ],
      clippingTool: [
        t('agent_starting_clips', 'Starting to cut the clips…'),
        t('agent_started_clips', 'The clips are being made'),
      ],
      clippingStatusTool: [
        t('agent_checking_clips', 'Checking your clips…'),
        t('agent_checked_clips', 'The clips are still being made'),
      ],
      generateImageTool: [
        t('agent_making_image', 'Making your image…'),
        t('agent_made_image', 'Made your image'),
      ],
      designImageTool: [
        t('agent_designing', 'Designing your graphic…'),
        t('agent_designed', 'Designed your graphic'),
      ],
      designStatusTool: [
        t('agent_designing_finish', 'Finishing your graphic…'),
        t('agent_designed', 'Designed your graphic'),
      ],
      canvaSearchTool: [
        t('agent_canva_searching', 'Looking in your Canva…'),
        t('agent_canva_searched', 'Looked in your Canva'),
      ],
      canvaCreateTool: [
        t('agent_canva_making', 'Making it in Canva…'),
        t('agent_canva_made', 'Made it in Canva'),
      ],
      canvaMediaTool: [
        t('agent_canva_bringing', 'Getting your design from Canva…'),
        t('agent_canva_brought', 'Got your design from Canva'),
      ],
      uploadFromUrlTool: [
        t('agent_uploading_media', 'Saving the file to your media library…'),
        t('agent_uploaded_media', 'Saved to your media library'),
      ],
      mediaListTool: [
        t('agent_reading_media', 'Looking in your media library…'),
        t('agent_read_media', 'Looked in your media library'),
      ],
      mediaStatusTool: [
        t('agent_checking_media', 'Checking the file…'),
        t('agent_checked_media', 'Checked the file'),
      ],
    }),
    [t]
  );
};

const ToolStatus: FC<ToolProps> = ({ name, status, result }) => {
  const t = useT();
  const labels = useToolLabels();
  const [running, done] = labels[name] || [
    t('agent_working', 'Working on it…'),
    t('agent_worked', 'Done'),
  ];
  return (
    <ToolLine
      running={running}
      done={done}
      finished={status === 'complete'}
      error={errorOf(parse(result))}
    />
  );
};

const POSTS_SHOWN = 6;

const PostState: FC<{ state: string }> = ({ state }) => {
  const t = useT();
  const [label, className] =
    state === 'ERROR'
      ? [t('failed', 'Failed'), 'bg-red-500/10 text-red-500']
      : state === 'PUBLISHED'
      ? [
          t('published', 'Published'),
          'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
        ]
      : state === 'DRAFT'
      ? [t('draft', 'Draft'), 'bg-newBgLineColor text-textItemBlur']
      : [t('scheduled', 'Scheduled'), 'bg-boxFocused text-textItemFocused'];
  return (
    <span
      className={clsx(
        'shrink-0 h-[22px] px-[8px] rounded-full text-[12px] font-[500] flex items-center',
        className
      )}
    >
      {label}
    </span>
  );
};

const PostsCard: FC<ToolProps> = (props) => {
  const t = useT();
  const [all, setAll] = useState(false);
  const data = parse(props.result)?.output;

  if (!Array.isArray(data?.posts)) {
    return <ToolStatus {...props} />;
  }

  const posts: any[] = data.posts;
  const total = data.total || posts.length;

  return (
    <ToolCard
      title={
        !total
          ? t('agent_no_posts', 'No posts in this period')
          : total === 1
          ? t('agent_one_post', '1 post')
          : t('agent_posts_count', '{{count}} posts', { count: total })
      }
      action={
        <Link href="/launches" className={textButton}>
          {t('open_calendar', 'Open calendar')}
        </Link>
      }
    >
      {!!posts.length && (
        <div className="flex flex-col">
          {(all ? posts : posts.slice(0, POSTS_SHOWN)).map((post, index) => (
            <a
              // a repeating post is listed once per repetition with the same id
              key={`${post.id}-${index}`}
              href={`/p/${post.id}?share=true`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex gap-[12px] px-[14px] py-[10px] border-t border-newBorder hover:bg-boxHover transition-colors"
            >
              <ChannelPicture
                picture={post.integrationPicture}
                identifier={post.platform}
                size={30}
              />
              <span className="flex-1 min-w-0 flex flex-col gap-[2px]">
                <span className="text-[14px] leading-[20px] truncate">
                  {postText(post.content) || t('no_content', 'no content')}
                </span>
                <span className="text-[12px] leading-[16px] text-textItemBlur truncate tabular-nums">
                  {[postDate(post.publishDate), post.integrationName]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                {!!post.error && (
                  <span className="text-[12px] leading-[17px] text-red-500 break-words">
                    {post.error}
                  </span>
                )}
              </span>
              <PostState state={post.state} />
            </a>
          ))}
          {posts.length > POSTS_SHOWN && (
            <button
              type="button"
              onClick={() => setAll(!all)}
              className="h-[40px] border-t border-newBorder text-[13px] font-[500] text-textItemBlur hover:bg-boxHover hover:text-newTextColor"
            >
              {all
                ? t('show_less', 'Show less')
                : t('agent_show_all', 'Show all {{count}}', {
                    count: posts.length,
                  })}
            </button>
          )}
        </div>
      )}
    </ToolCard>
  );
};

const METRICS_SHOWN = 6;

const AnalyticsCard: FC<ToolProps> = (props) => {
  const t = useT();
  const { integrations } = useAgentContext();
  const metrics: AnalyticsMetric[] = parse(props.result)?.output?.analytics;

  if (!Array.isArray(metrics)) {
    return <ToolStatus {...props} />;
  }

  const channel = integrations.find((p) => p.id === props.args?.id);
  const days = props.args?.days || 7;

  return (
    <ToolCard
      title={
        <span className="flex items-center gap-[10px] min-w-0">
          {channel && (
            <ChannelPicture
              picture={channel.picture}
              identifier={channel.identifier}
              size={24}
            />
          )}
          <span className="truncate">
            {channel?.name || t('agent_post_numbers', 'Post numbers')}
          </span>
          <span className="shrink-0 text-[13px] font-[400] text-textItemBlur">
            {t('agent_last_days', 'last {{days}} days', { days })}
          </span>
        </span>
      }
    >
      {metrics.length ? (
        <div
          className={clsx(
            'grid mobile:grid-cols-2 gap-[10px] p-[14px] pt-[4px]',
            [2, 4].includes(metrics.length) ? 'grid-cols-2' : 'grid-cols-3'
          )}
        >
          {metrics.slice(0, METRICS_SHOWN).map((metric) => (
            <MetricTile key={metric.label} metric={metric} />
          ))}
        </div>
      ) : (
        <div className="px-[14px] pb-[14px] text-[13px] text-textItemBlur">
          {t('agent_no_numbers', 'There are no numbers for this period yet.')}
        </div>
      )}
    </ToolCard>
  );
};

// a picture or a video that was made, ready for a post
const MadeMedia: FC<{ media: AgentMedia; title: string }> = ({
  media,
  title,
}) => {
  const t = useT();
  const openEditor = useOpenEditor();
  const { composer } = useAgentContext();
  const user = useUser();
  return (
    <div className="w-[320px] max-w-full rounded-[14px] bg-newBgColorInner border border-newBorder overflow-hidden">
      <a href={media.path} target="_blank" rel="noopener noreferrer">
        {hasExtension(media.path, 'mp4') ? (
          <video
            controls
            preload="metadata"
            src={media.path}
            className="block w-full max-h-[420px] bg-black"
          />
        ) : hasExtension(media.path, 'pdf') ? (
          <PdfTile className="!h-[160px]" />
        ) : (
          <MediaImage
            src={media.path}
            width={420}
            alt={title}
            className="block w-full max-h-[420px] object-cover"
          />
        )}
      </a>
      <div className="flex gap-[8px] p-[10px]">
        {!user?.creativeOnly && (
          <button
            type="button"
            onClick={() => openEditor({ image: [media] })}
            className={clsx(smallButton, 'flex-1')}
          >
            {t('create_new_post', 'Create Post')}
          </button>
        )}
        <button
          type="button"
          onClick={() => composer.current?.attach(media)}
          className={clsx(smallButton, 'flex-1')}
        >
          {t('agent_use_in_chat', 'Use in chat')}
        </button>
      </div>
    </div>
  );
};

// generateImageTool and uploadFromUrlTool return a path, videoStatusTool a url
const MediaCard: FC<ToolProps> = (props) => {
  const data = parse(props.result);
  const path = data?.path || data?.url;
  const t = useT();
  const { data: chats } = useThreads();
  const setUpImages = useImagesSetup();

  if (!path) {
    return props.name === 'generateImageTool' &&
      errorOf(data) &&
      chats?.images === false ? (
      <div className="flex flex-col items-start gap-[8px]">
        <ToolStatus {...props} />
        <button type="button" className={smallButton} onClick={setUpImages}>
          {t('ai_set_up_images', 'Set up images')}
        </button>
      </div>
    ) : (
      <ToolStatus {...props} />
    );
  }

  if (data.pages?.length) {
    return (
      <div className="flex flex-wrap gap-[12px]">
        {data.pages.map((page: any) => (
          <MadeMedia key={page.id} media={page} title={props.args?.title || ''} />
        ))}
      </div>
    );
  }

  return (
    <MadeMedia
      media={{ id: data.id || makeId(10), path }}
      title={props.args?.prompt || ''}
    />
  );
};

const ClipsCard: FC<ToolProps> = (props) => {
  const clips = (parse(props.result)?.clips || []).filter((p: any) => p.url);

  if (!clips.length) {
    return <ToolStatus {...props} />;
  }

  return (
    <div className="flex flex-wrap gap-[12px]">
      {clips.map((clip: any) => (
        <MadeMedia
          key={clip.id}
          media={{ id: clip.id, path: clip.url }}
          title={clip.title}
        />
      ))}
    </div>
  );
};

const MediaListCard: FC<ToolProps> = (props) => {
  const t = useT();
  const { composer } = useAgentContext();
  const list = parse(props.result)?.output;

  if (!Array.isArray(list) || !list.length) {
    return <ToolStatus {...props} />;
  }

  return (
    <ToolCard
      title={t('agent_media_title', 'From your media library')}
      action={
        <span className="text-[12px] text-textItemBlur">
          {t('agent_media_hint', 'Click to use it')}
        </span>
      }
    >
      <div className="grid grid-cols-6 mobile:grid-cols-4 gap-[8px] p-[14px] pt-[4px]">
        {list.map((media: any) => (
          <button
            key={media.id}
            type="button"
            title={media.originalName || media.name}
            onClick={() =>
              composer.current?.attach({ id: media.id, path: media.path })
            }
            className="aspect-square rounded-[8px] overflow-hidden border border-newBorder bg-newBgLineColor hover:border-btnPrimary"
          >
            {hasExtension(media.path, 'mp4') ? (
              <video
                src={`${media.path}#t=0.1`}
                preload="metadata"
                className="w-full h-full object-cover"
              />
            ) : hasExtension(media.path, 'pdf') ? (
              <PdfTile />
            ) : (
              <MediaImage
                src={media.path}
                width={128}
                alt={media.originalName || media.name}
                className="w-full h-full object-cover"
              />
            )}
          </button>
        ))}
      </div>
    </ToolCard>
  );
};

const CHANNELS_SHOWN = 12;

// the channels, a click picks one for the chat
const ChannelsCard: FC<ToolProps> = (props) => {
  const t = useT();
  const { integrations, properties, setChannels } = useAgentContext();
  const [all, setAll] = useState(false);
  const list = parse(props.result)?.output;

  if (!Array.isArray(list) || !list.length) {
    return <ToolStatus {...props} />;
  }

  return (
    <ToolCard
      title={t('agent_your_channels', 'Your channels')}
      action={
        <span className="text-[12px] text-textItemBlur">
          {t('agent_channels_hint', 'Pick the ones to use')}
        </span>
      }
    >
      <div className="grid grid-cols-2 mobile:grid-cols-1 gap-[4px] px-[8px] pb-[8px]">
        {(all ? list : list.slice(0, CHANNELS_SHOWN)).map((item: any) => {
          const channel = integrations.find((p) => p.id === item.id);
          const selected = properties.some((p) => p.id === item.id);
          return (
            <button
              key={item.id}
              type="button"
              role="checkbox"
              aria-checked={selected}
              disabled={!channel || !isUsable(channel)}
              onClick={() => setChannels([item.id], !selected)}
              className="h-[42px] px-[8px] min-w-0 flex items-center gap-[10px] rounded-[9px] text-start text-[14px] hover:bg-boxHover disabled:opacity-50 disabled:pointer-events-none"
            >
              <ChannelPicture
                picture={item.picture}
                identifier={item.platform}
                size={26}
              />
              <span className="flex-1 min-w-0 truncate">{item.name}</span>
              <CheckBox checked={selected} />
            </button>
          );
        })}
      </div>
      {list.length > CHANNELS_SHOWN && !all && (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="w-full h-[40px] border-t border-newBorder text-[13px] font-[500] text-textItemBlur hover:bg-boxHover hover:text-newTextColor"
        >
          {t('agent_show_all', 'Show all {{count}}', { count: list.length })}
        </button>
      )}
    </ToolCard>
  );
};

const ScheduledCard: FC<ToolProps> = (props) => {
  const t = useT();
  const { integrations } = useAgentContext();
  const list = parse(props.result)?.output;

  if (!Array.isArray(list) || !list.length) {
    return <ToolStatus {...props} />;
  }

  // one result per post that was asked for, in the same order
  const asked: any[] = props.args?.socialPost || [];
  const drafts = asked.length > 0 && asked.every((p) => p.type === 'draft');

  return (
    <ToolCard
      title={
        <span className="flex items-center gap-[8px]">
          <span className="w-[20px] h-[20px] shrink-0 rounded-full bg-emerald-500 text-white flex items-center justify-center">
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <path
                d="M2.5 6.2 5 8.5l4.5-5"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          {drafts
            ? t('agent_saved_as_draft', 'Saved as draft')
            : t('agent_scheduled', 'Added to your calendar')}
        </span>
      }
      action={
        <Link href="/launches" className={textButton}>
          {t('open_calendar', 'Open calendar')}
        </Link>
      }
    >
      {list.map((post: any, index: number) => {
        const channel = integrations.find((p) => p.id === post.integration);
        const source =
          asked[index]?.integrationId === post.integration
            ? asked[index]
            : asked.find((p) => p.integrationId === post.integration);
        return (
          <div
            key={post.postId}
            className="flex items-center gap-[12px] px-[14px] py-[10px] border-t border-newBorder"
          >
            <ChannelPicture
              picture={channel?.picture}
              identifier={channel?.identifier}
              size={30}
            />
            <span className="flex-1 min-w-0 flex flex-col gap-[2px]">
              <span className="text-[14px] leading-[20px] truncate">
                {postText(source?.postsAndComments?.[0]?.content) ||
                  channel?.name}
              </span>
              <span className="text-[12px] leading-[16px] text-textItemBlur truncate tabular-nums">
                {[
                  source?.type === 'now'
                    ? t('agent_posting_now', 'Posting now')
                    : postDate(source?.date),
                  channel?.name,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </span>
            {!!post.previewUrl && (
              <a
                href={post.previewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={textButton}
              >
                {t('preview', 'Preview')}
              </a>
            )}
          </div>
        );
      })}
    </ToolCard>
  );
};

const CreativeRequestsCard: FC<ToolProps> = (props) => {
  const t = useT();
  const list = parse(props.result)?.output;

  if (!Array.isArray(list) || !list.length) {
    return <ToolStatus {...props} />;
  }

  return (
    <ToolCard
      title={t('agent_creative_requests', 'Creative requests')}
      action={
        <Link href="/creatives" className={textButton}>
          {t('open_creatives', 'Open creatives')}
        </Link>
      }
    >
      {list.map((request: any, index: number) => (
        <div
          key={request.id || index}
          className="flex items-center gap-[12px] px-[14px] py-[10px] border-t border-newBorder"
        >
          <span className="flex-1 min-w-0 flex flex-col gap-[2px]">
            <span className="text-[14px] leading-[20px] truncate">
              {request.title}
            </span>
            <span
              className={clsx(
                'text-[12px] leading-[16px]',
                request.error
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-textItemBlur'
              )}
            >
              {request.error ||
                (request.duplicate
                  ? t('request_exists', 'On the board already')
                  : t('creative_requested', 'Request sent'))}
            </span>
          </span>
          {!!request.id && (
            <Link
              href={`/creatives?creative=${request.id}`}
              className={textButton}
            >
              {t('open', 'Open')}
            </Link>
          )}
        </div>
      ))}
    </ToolCard>
  );
};

const CARDS: Record<string, FC<ToolProps>> = {
  postsListTool: PostsCard,
  integrationAnalyticsTool: AnalyticsCard,
  postAnalyticsTool: AnalyticsCard,
  generateImageTool: MediaCard,
  designImageTool: MediaCard,
  designStatusTool: MediaCard,
  canvaCreateTool: MediaCard,
  canvaMediaTool: MediaCard,
  uploadFromUrlTool: MediaCard,
  videoStatusTool: MediaCard,
  clippingStatusTool: ClipsCard,
  mediaListTool: MediaListCard,
  integrationList: ChannelsCard,
  integrationSchedulePostTool: ScheduledCard,
  creativeRequestTool: CreativeRequestsCard,
};

// memo and one action object: registering again remounts the cards in the chat
const RegisterCard: FC<{ name: string }> = memo(({ name }) => {
  const [action] = useState(() => {
    const Card = CARDS[name];
    return {
      name,
      available: 'disabled' as const,
      render: (props: any) => (
        <Card
          name={name}
          args={props.args}
          status={props.status}
          result={props.result}
        />
      ),
    };
  });
  useCopilotAction(action);
  return null;
});
RegisterCard.displayName = 'RegisterCard';

const RegisterStatus: FC = memo(() => {
  const [action] = useState(() => ({
    name: '*' as const,
    render: (props: any) => (
      <ToolStatus
        name={props.name}
        args={props.args}
        status={props.status}
        result={props.result}
      />
    ),
  }));
  useCopilotAction(action);
  return null;
});
RegisterStatus.displayName = 'RegisterStatus';

// How the tools of the assistant look in the chat, never their raw output
export const ToolCards: FC = memo(() => (
  <>
    {Object.keys(CARDS).map((name) => (
      <RegisterCard key={name} name={name} />
    ))}
    <RegisterStatus />
  </>
));
ToolCards.displayName = 'ToolCards';
