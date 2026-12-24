import { AgentToolInterface } from '@gitroom/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { Injectable } from '@nestjs/common';
import { CreativesService } from '@gitroom/nestjs-libraries/database/prisma/creatives/creatives.service';
import z from 'zod';
import { checkAuth } from '@gitroom/nestjs-libraries/chat/auth.context';

const date = z
  .string()
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Invalid date');

@Injectable()
export class CreativeRequestTool implements AgentToolInterface {
  constructor(private _creativesService: CreativesService) {}
  name = 'creativeRequestTool';
  job = 'requests' as const;
  optionalOnSelfHosted = true;

  run() {
    return createTool({
      id: 'creativeRequestTool',
      description: `This tool asks the graphic designers and content creators of the team to make images, videos or captions, for example one request per row of a content calendar. It does not schedule a post: the creative is made, approved by a social media manager and scheduled after that. A request with the same title, group and publishDate as an existing one is not created twice. The people it is assigned to are notified, so confirm the list of requests with the user first`,
      inputSchema: z.object({
        requests: z
          .array(
            z.object({
              title: z
                .string()
                .trim()
                .min(1)
                .max(200)
                .describe('Short name of what has to be made'),
              brief: z
                .string()
                .max(10000)
                .optional()
                .describe(
                  'What it should show, the text on it, sizes, links to examples'
                ),
              caption: z
                .string()
                .max(100000)
                .optional()
                .describe(
                  'Plain text of the post, when it is written already. Leave it out to have it written by the team'
                ),
              group: z
                .string()
                .optional()
                .describe('Group (customer) id from the groupList tool'),
              integrations: z
                .array(z.string())
                .max(100)
                .default([])
                .describe(
                  'Ids from the integrationList tool where it will be posted, they must belong to the group'
                ),
              assignees: z
                .array(z.string())
                .max(20)
                .default([])
                .describe(
                  'Ids from the creativeTeamTool, for example a designer and a writer. Empty = anyone in the team can make it'
                ),
              dueDate: date
                .optional()
                .describe('UTC date the creative has to be ready, ISO 8601'),
              publishDate: date
                .optional()
                .describe('UTC date the post should go out, ISO 8601'),
            })
          )
          .min(1)
          .max(50),
      }),
      mcp: {
        annotations: {
          title: 'Request Creatives',
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: false,
          openWorldHint: false,
        },
      },
      outputSchema: z.object({
        output: z.array(
          z.object({
            title: z.string(),
            id: z.string().optional(),
            url: z.string().optional(),
            duplicate: z
              .boolean()
              .optional()
              .describe('True when this request existed already'),
            error: z.string().optional(),
          })
        ),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        const requestContext = context?.requestContext as any;
        const viewer = await this._creativesService.agentViewer(
          JSON.parse(requestContext?.get('organization') as string).id,
          requestContext?.get('userId')
        );

        const { results } = await this._creativesService.createRequests(
          viewer,
          (inputData.requests as any[]).map((p) => ({
            title: p.title,
            brief: p.brief,
            content: p.caption,
            customerId: p.group,
            channelIds: p.integrations,
            assigneeIds: p.assignees,
            dueDate: p.dueDate,
            publishDate: p.publishDate,
          }))
        );

        return {
          output: results.map((p) => ({
            ...p,
            ...(p.id
              ? {
                  url: `${process.env.FRONTEND_URL}/creatives?creative=${p.id}`,
                }
              : {}),
          })),
        };
      },
    });
  }
}
