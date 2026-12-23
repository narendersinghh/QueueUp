import { AgentToolInterface } from '@gitroom/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { Injectable } from '@nestjs/common';
import { CreativesService } from '@gitroom/nestjs-libraries/database/prisma/creatives/creatives.service';
import z from 'zod';
import { creativeViewerOf } from '@gitroom/nestjs-libraries/chat/auth.context';

@Injectable()
export class CreativeClientsTool implements AgentToolInterface {
  constructor(private _creativesService: CreativesService) {}
  name = 'creativeClientsTool';
  creative = 'only' as const;

  run() {
    return createTool({
      id: 'creativeClientsTool',
      description: `This tool lists the clients the user works for, with their website, brand notes and channels. Read it before writing or drawing something for a client`,
      inputSchema: z.object({}),
      outputSchema: z.object({
        output: z.array(
          z.object({
            id: z.string(),
            name: z.string(),
            website: z.string().nullish(),
            about: z.string().nullish(),
            brandNotes: z.string().nullish(),
            channels: z.array(
              z.object({
                id: z.string(),
                name: z.string(),
                platform: z.string(),
              })
            ),
          })
        ),
      }),
      execute: async (inputData, context) => {
        const { clients } = await this._creativesService.getClients(
          creativeViewerOf(context)
        );

        return {
          output: clients.map((p) => ({
            id: p.id,
            name: p.name,
            website: p.website,
            about: p.about,
            brandNotes: p.brandNotes,
            channels: p.channels.map((c) => ({
              id: c.id,
              name: c.name,
              platform: c.identifier,
            })),
          })),
        };
      },
    });
  }
}
