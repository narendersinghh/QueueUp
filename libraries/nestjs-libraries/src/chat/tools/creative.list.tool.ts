import { AgentToolInterface } from '@gitroom/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { Injectable } from '@nestjs/common';
import { CreativeStatus } from '@prisma/client';
import { CreativesService } from '@gitroom/nestjs-libraries/database/prisma/creatives/creatives.service';
import z from 'zod';
import { creativeViewerOf } from '@gitroom/nestjs-libraries/chat/auth.context';

@Injectable()
export class CreativeListTool implements AgentToolInterface {
  constructor(private _creativesService: CreativesService) {}
  name = 'creativeListTool';
  creative = 'only' as const;

  run() {
    return createTool({
      id: 'creativeListTool',
      description: `This tool lists the creatives of the user, 60 per page, with their brief, status, dates and current caption and media. REQUESTED still has to be made, CHANGES_REQUESTED has notes to work on. Pass an id to read one creative with its notes`,
      inputSchema: z.object({
        id: z
          .string()
          .optional()
          .describe('Only this creative, with its notes'),
        status: z.nativeEnum(CreativeStatus).optional(),
        mine: z
          .boolean()
          .default(false)
          .describe('Only the ones the user made or is assigned to'),
        search: z.string().max(200).optional(),
        page: z.number().int().min(0).default(0),
      }),
      outputSchema: z.object({
        output: z.array(z.any()),
        hasMore: z.boolean(),
      }),
      execute: async (inputData, context) => {
        const viewer = creativeViewerOf(context);
        const { creatives, hasMore } = inputData.id
          ? {
              creatives: [
                await this._creativesService.getCreative(viewer, inputData.id),
              ],
              hasMore: false,
            }
          : await this._creativesService.getCreatives(viewer, {
              status: inputData.status,
              mine: inputData.mine ? '1' : undefined,
              search: inputData.search,
              page: inputData.page,
            });

        return {
          hasMore,
          output: creatives.map((p) => ({
            id: p.id,
            title: p.title,
            status: p.status,
            brief: p.brief,
            dueDate: p.dueDate,
            publishDate: p.publishDate,
            client: p.client?.name,
            channels: p.channels.map((c) => ({
              name: c.name,
              platform: c.identifier,
            })),
            assignees: p.assignees.map((a) => a.name),
            caption: p.content,
            media: p.media.map(({ id, path }) => ({ id, path })),
            openNotes: p.openNotes,
            url: `${process.env.FRONTEND_URL}/creatives?creative=${p.id}`,
            ...('events' in p
              ? {
                  notes: p.events
                    .filter((e) => e.message)
                    .map((e) => ({
                      by: e.createdBy.name,
                      version: e.version,
                      message: e.message,
                      resolved: !!e.resolvedAt,
                    })),
                }
              : {}),
          })),
        };
      },
    });
  }
}
