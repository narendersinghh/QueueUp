import { AgentToolInterface } from '@gitroom/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { HttpException, Injectable } from '@nestjs/common';
import { CreativesService } from '@gitroom/nestjs-libraries/database/prisma/creatives/creatives.service';
import z from 'zod';
import { creativeViewerOf } from '@gitroom/nestjs-libraries/chat/auth.context';

@Injectable()
export class CreativeSubmitTool implements AgentToolInterface {
  constructor(private _creativesService: CreativesService) {}
  name = 'creativeSubmitTool';
  creative = 'only' as const;

  run() {
    return createTool({
      id: 'creativeSubmitTool',
      description: `This tool sends a caption, images, videos or a PDF to the social media manager for review. With an id it adds a version to that creative, without one it makes a new creative. It never publishes or schedules anything. The managers are notified, so show the user what will be sent and get their confirmation first`,
      inputSchema: z.object({
        id: z
          .string()
          .optional()
          .describe('The creative it is made for, from the creativeListTool'),
        title: z
          .string()
          .trim()
          .max(200)
          .optional()
          .describe('Short name, only for a new creative'),
        client: z
          .string()
          .optional()
          .describe(
            'Client id from the creativeClientsTool, only for a new creative'
          ),
        channels: z
          .array(z.string())
          .max(100)
          .default([])
          .describe(
            'Channel ids of that client where it is meant for, only for a new creative'
          ),
        caption: z
          .string()
          .max(100000)
          .optional()
          .describe('Plain text. Left out = the caption stays as it is'),
        media: z
          .array(z.string())
          .max(50)
          .optional()
          .describe(
            'Ids of the images, videos and PDFs, all of them in their order. Left out = the media stays as it is'
          ),
        note: z
          .string()
          .trim()
          .max(2000)
          .optional()
          .describe('A message for the manager'),
      }),
      outputSchema: z.object({
        id: z.string().optional(),
        title: z.string().optional(),
        url: z.string().optional(),
        error: z.string().optional(),
      }),
      execute: async (inputData, context) => {
        const viewer = creativeViewerOf(context);
        const version = {
          content: inputData.caption,
          media: inputData.media?.map((id: string) => ({ id })),
          note: inputData.note,
        };
        if (!inputData.id && !inputData.title) {
          return { error: 'A new creative needs a title' };
        }

        try {
          const { id, title } = inputData.id
            ? await this._creativesService.addVersion(
                viewer,
                inputData.id,
                version
              )
            : await this._creativesService.createCreative(viewer, {
                ...version,
                title: inputData.title!,
                customerId: inputData.client,
                channelIds: inputData.channels,
              });
          return {
            id,
            title,
            url: `${process.env.FRONTEND_URL}/creatives?creative=${id}`,
          };
        } catch (err) {
          if (err instanceof HttpException) {
            return { error: err.message };
          }
          throw err;
        }
      },
    });
  }
}
