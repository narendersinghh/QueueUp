'use client';

import React, { FC, useCallback, useState } from 'react';
import clsx from 'clsx';
import dayjs from 'dayjs';
import { useCopilotAction } from '@copilotkit/react-core';
import { PdfTile } from '@gitroom/react/helpers/pdf.frame';
import { makeId } from '@gitroom/nestjs-libraries/services/make.is';
import { hasExtension } from '@gitroom/helpers/utils/has.extension';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import { fromUtc } from '@gitroom/frontend/components/layout/set.timezone';
import { AddEditModal } from '@gitroom/frontend/components/new-launch/add.edit.modal.client';
import { ExistingDataContextProvider } from '@gitroom/frontend/components/launches/helpers/use.existing.data';
import { useAgentContext } from '@gitroom/frontend/components/agents/agent';
import { ChannelPicture } from '@gitroom/frontend/components/agents/agent.channels';
import {
  postDate,
  postText,
  smallButton,
  ToolCard,
  ToolLine,
} from '@gitroom/frontend/components/agents/agent.tools';

interface ManualPost {
  integrationId: string;
  date: string;
  settings?: Record<string, any>;
  posts?: { content: string; attachments?: { id: string; path: string }[] }[];
}

export const ManualPosting: FC = () => {
  const t = useT();
  useCopilotAction({
    name: 'manualPosting',
    description:
      'This tool should be triggered when the user wants to manually add the generated post',
    parameters: [
      {
        name: 'list',
        type: 'object[]',
        description:
          'list of posts to schedule to different social media (integration ids)',
        attributes: [
          {
            name: 'integrationId',
            type: 'string',
            description: 'The integration id',
          },
          {
            name: 'date',
            type: 'string',
            description: 'UTC date of the scheduled post',
          },
          {
            name: 'settings',
            type: 'object',
            description: 'Settings for the integration [input:settings]',
          },
          {
            name: 'posts',
            type: 'object[]',
            description: 'list of posts / comments (one under another)',
            attributes: [
              {
                name: 'content',
                type: 'string',
                description: 'the content of the post',
              },
              {
                name: 'attachments',
                type: 'object[]',
                description: 'list of attachments',
                attributes: [
                  {
                    name: 'id',
                    type: 'string',
                    description: 'id of the attachment',
                  },
                  {
                    name: 'path',
                    type: 'string',
                    description: 'url of the attachment',
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
    renderAndWaitForResponse: ({ args, status, respond }) =>
      status === 'executing' ? (
        <ManualPostingCard
          list={(args.list || []) as ManualPost[]}
          respond={respond}
        />
      ) : (
        <ToolLine
          running={t('agent_preparing_posts', 'Preparing the posts…')}
          done={t('agent_reviewed_posts', 'Posts reviewed')}
          finished={status === 'complete'}
        />
      ),
  });
  return null;
};

const ManualPostingCard: FC<{
  list: ManualPost[];
  respond?: (value: any) => void;
}> = ({ list, respond }) => {
  const t = useT();
  const modals = useModals();
  const { integrations } = useAgentContext();
  const [saved, setSaved] = useState<number[]>([]);
  const next = list.findIndex((p, index) => !saved.includes(index));

  const open = useCallback(
    (index: number) => {
      const post = list[index];
      const integration = integrations.find((p) => p.id === post.integrationId);
      const date = dayjs.utc(post.date).isValid()
        ? dayjs.utc(post.date)
        : dayjs.utc();
      const group = makeId(10);
      const posts = (post.posts || []).map((p) => ({
        content: p.content || '',
        id: makeId(10),
        image: (p.attachments || []).map((a) => ({ id: a.id, path: a.path })),
      }));

      modals.openModal({
        id: 'add-edit-modal',
        closeOnClickOutside: false,
        removeLayout: true,
        closeOnEscape: false,
        withCloseButton: false,
        askClose: true,
        fullScreen: true,
        size: '80%',
        title: ``,
        classNames: {
          modal: 'w-[100%] max-w-[1400px] text-textColor',
        },
        children: (
          <ExistingDataContextProvider
            value={{
              group,
              integration: post.integrationId,
              integrationPicture: integration?.picture || '',
              settings: post.settings || {},
              posts: posts.map((p) => ({
                approvedSubmitForOrder: 'NO',
                content: p.content,
                createdAt: new Date().toISOString(),
                state: 'DRAFT',
                id: p.id,
                settings: JSON.stringify(post.settings || {}),
                group,
                integrationId: post.integrationId,
                integration,
                publishDate: date.toISOString(),
                image: p.image,
              })),
            }}
          >
            <AddEditModal
              date={fromUtc(date)}
              allIntegrations={integrations}
              integrations={integrations.filter(
                (p) => p.id === post.integrationId
              )}
              onlyValues={posts}
              reopenModal={() => {}}
              mutate={() => {
                const all = [...saved.filter((p) => p !== index), index];
                setSaved(all);
                if (all.length === list.length) {
                  respond?.('User scheduled all the posts');
                }
              }}
            />
          </ExistingDataContextProvider>
        ),
      });
    },
    [list, integrations, saved, respond]
  );

  return (
    <ToolCard
      title={
        list.length === 1
          ? t('agent_post_ready', 'Your post is ready')
          : t('agent_posts_ready', 'Your {{count}} posts are ready', {
              count: list.length,
            })
      }
      action={
        list.length > 1 && (
          <span className="text-[12px] text-textItemBlur tabular-nums">
            {t('agent_posts_added', '{{done}} of {{count}} added', {
              done: saved.length,
              count: list.length,
            })}
          </span>
        )
      }
    >
      {list.map((post, index) => {
        const channel = integrations.find((p) => p.id === post.integrationId);
        const media = (post.posts || []).flatMap((p) => p.attachments || []);
        const comments = (post.posts?.length || 1) - 1;
        return (
          <div
            key={index}
            className={clsx(
              'flex gap-[12px] px-[14px] py-[12px] border-t border-newBorder',
              saved.includes(index) && 'opacity-60'
            )}
          >
            <ChannelPicture
              picture={channel?.picture}
              identifier={channel?.identifier}
              size={30}
            />
            <div className="flex-1 min-w-0 flex flex-col gap-[6px]">
              <div className="flex flex-wrap items-baseline gap-x-[8px] text-[13px] leading-[18px]">
                <span className="font-[600] text-[14px]">
                  {channel?.name || t('agent_unknown_channel', 'Channel')}
                </span>
                <span className="text-textItemBlur tabular-nums">
                  {postDate(post.date)}
                </span>
              </div>
              <div className="text-[14px] leading-[21px] whitespace-pre-line break-words line-clamp-6">
                {postText(post.posts?.[0]?.content)}
              </div>
              {!!media.length && (
                <div className="flex flex-wrap gap-[6px]">
                  {media.map((item) =>
                    hasExtension(item.path, 'mp4') ? (
                      <video
                        key={item.path}
                        src={`${item.path}#t=0.1`}
                        preload="metadata"
                        className="w-[64px] h-[64px] rounded-[8px] object-cover border border-newBorder"
                      />
                    ) : hasExtension(item.path, 'pdf') ? (
                      <PdfTile
                        key={item.path}
                        className="!w-[64px] !h-[64px] rounded-[8px]"
                      />
                    ) : (
                      <img
                        key={item.path}
                        src={item.path}
                        alt=""
                        className="w-[64px] h-[64px] rounded-[8px] object-cover border border-newBorder"
                      />
                    )
                  )}
                </div>
              )}
              {comments > 0 && (
                <div className="text-[12px] text-textItemBlur">
                  {comments === 1
                    ? t('agent_one_comment', 'and 1 comment')
                    : t('agent_comments', 'and {{count}} comments', {
                        count: comments,
                      })}
                </div>
              )}
            </div>
            {saved.includes(index) ? (
              <span className="shrink-0 text-[13px] font-[500] text-emerald-600 dark:text-emerald-400">
                {t('added', 'Added')}
              </span>
            ) : (
              list.length > 1 && (
                <button
                  type="button"
                  onClick={() => open(index)}
                  className={clsx(smallButton, 'shrink-0')}
                >
                  {t('open', 'Open')}
                </button>
              )
            )}
          </div>
        );
      })}
      <div className="flex justify-end gap-[8px] p-[12px] border-t border-newBorder">
        <button
          type="button"
          onClick={() =>
            respond?.(
              saved.length
                ? `User scheduled ${saved.length} of ${list.length} posts and skipped the rest`
                : 'User did not schedule the posts'
            )
          }
          className={smallButton}
        >
          {saved.length
            ? t('agent_skip_rest', 'Skip the rest')
            : t('not_now', 'Not now')}
        </button>
        {next > -1 && (
          <button
            type="button"
            onClick={() => open(next)}
            className="h-[34px] px-[14px] rounded-[9px] bg-btnPrimary text-white text-[13px] font-[600] hover:brightness-[1.15] transition-[filter]"
          >
            {list.length === 1
              ? t('agent_review_post', 'Review and schedule')
              : !saved.length
              ? t('agent_review_posts', 'Review the posts')
              : t('agent_review_next', 'Review the next one')}
          </button>
        )}
      </div>
    </ToolCard>
  );
};
