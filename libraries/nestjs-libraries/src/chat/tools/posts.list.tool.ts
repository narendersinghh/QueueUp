import { AgentToolInterface } from '@gitroom/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { PostsService } from '@gitroom/nestjs-libraries/database/prisma/posts/posts.service';
import { checkAuth } from '@gitroom/nestjs-libraries/chat/auth.context';
import striptags from 'striptags';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';

dayjs.extend(utc);

const PAGE_SIZE = 50;

const parseSettings = (settings: string | null) => {
  try {
    return JSON.parse(settings || '{}');
  } catch (err) {
    return {};
  }
};

// The page and MCP clients get everything, the assistant only what it needs to
// talk about the posts: the list stays in the chat and is paid with every message
const forAssistant = ({ output }: any) => {
  const few = output.posts.length <= 5;
  return {
    ...output,
    posts: output.posts.map((p: any) => {
      const text = striptags(p.content.replace(/</g, ' <'))
        .replace(/\s+/g, ' ')
        .trim();
      const max = few ? 2000 : 160;
      return {
        id: p.id,
        date: p.publishDate,
        state: p.state,
        channel: `${p.integrationName} (${p.platform})`,
        text: text.length > max ? `${text.slice(0, max)}…` : text,
        ...(p.error ? { error: p.error } : {}),
        ...(p.note ? { note: p.note } : {}),
        ...(few
          ? { integrationId: p.integrationId, settings: p.settings }
          : {}),
      };
    }),
    ...(few
      ? {}
      : { hint: 'For the whole text and the settings, list a shorter time' }),
  };
};

@Injectable()
export class PostsListTool implements AgentToolInterface {
  constructor(private _postsService: PostsService) {}
  name = 'postsListTool';
  job = 'posts' as const;

  run() {
    return createTool({
      id: 'postsListTool',
      mcp: {
        annotations: {
          title: 'List Posts',
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        },
      },
      description: `
List the organization's posts scheduled to be published between two dates (the same data as the "List Posts" API endpoint).
Returns the posts in the window whatever their state (scheduled, draft, published, errored), ordered by publish date.
"startDate" and "endDate" are required (UTC) - prefer a narrow window (days or weeks) over a wide one.
Results are paged, 50 posts per page: "total" is the number of posts in the window and "hasMore" tells if there are more pages - to get the next page, call again with the same parameters and "page" + 1 (the first page is 0).
Each item has an "id", its publish date, state, error (for errored posts), content, channel and current provider settings.
`,
      inputSchema: z.object({
        startDate: z
          .string()
          .describe(
            'Start of the window (UTC), for example 2026-07-20T00:00:00'
          ),
        endDate: z
          .string()
          .describe('End of the window (UTC), for example 2026-08-20T00:00:00'),
        customer: z
          .string()
          .optional()
          .describe('Optional customer (group) id to filter the channels by'),
        page: z
          .number()
          .int()
          .min(0)
          .optional()
          .describe('Page number, starts at 0 (default 0)'),
      }),
      outputSchema: z.object({
        output: z.object({
          posts: z.array(
            z.object({
              id: z.string().describe('The post id'),
              publishDate: z.string().describe('UTC time'),
              state: z.string().describe('QUEUE, DRAFT, PUBLISHED or ERROR'),
              error: z
                .string()
                .nullable()
                .describe(
                  'Why an errored post failed, in plain words, null for the others'
                ),
              note: z
                .string()
                .nullable()
                .describe(
                  'Something the user should know about a published post, null otherwise'
                ),
              content: z.string(),
              settings: z.any().describe('The post current provider settings'),
              group: z.string(),
              integrationId: z.string(),
              platform: z.string(),
              integrationName: z.string(),
              integrationPicture: z
                .string()
                .nullable()
                .describe(
                  "The channel's profile picture URL, null when it has none"
                ),
            })
          ),
          total: z.number().describe('Number of posts in the window'),
          page: z.number(),
          limit: z.number().describe('Posts per page'),
          hasMore: z.boolean().describe('True if there are more pages'),
        }),
      }),
      toModelOutput: (result: any) => ({
        type: 'json',
        value: forAssistant(result),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        const organizationId = JSON.parse(
          (context?.requestContext as any)?.get('organization') as string
        ).id;

        const list: any[] =
          (await this._postsService.getPosts(organizationId, {
            startDate: inputData.startDate,
            endDate: inputData.endDate,
            customer: inputData.customer,
          } as any)) || [];
        const page = inputData.page || 0;
        const start = page * PAGE_SIZE;
        const posts = [...list]
          .sort(
            (a, b) =>
              dayjs(a.publishDate).valueOf() - dayjs(b.publishDate).valueOf()
          )
          .slice(start, start + PAGE_SIZE);

        return {
          output: {
            posts: posts.map((p: any) => ({
              id: p.id,
              publishDate: dayjs(p.publishDate)
                .utc()
                .format('YYYY-MM-DDTHH:mm:ss'),
              state: p.state,
              error: p.error ?? null,
              note: p.note ?? null,
              content: p.content || '',
              settings: parseSettings(p.settings),
              group: p.group,
              integrationId: p.integration?.id,
              platform: p.integration?.providerIdentifier,
              integrationName: p.integration?.name,
              integrationPicture: p.integration?.picture || null,
            })),
            total: list.length,
            page,
            limit: PAGE_SIZE,
            hasMore: start + PAGE_SIZE < list.length,
          },
        };
      },
    });
  }
}
