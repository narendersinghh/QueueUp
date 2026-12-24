import { AgentToolInterface } from '@gitroom/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { Injectable } from '@nestjs/common';
import { CreativesService } from '@gitroom/nestjs-libraries/database/prisma/creatives/creatives.service';
import z from 'zod';
import { checkAuth } from '@gitroom/nestjs-libraries/chat/auth.context';

@Injectable()
export class CreativeTeamTool implements AgentToolInterface {
  constructor(private _creativesService: CreativesService) {}
  name = 'creativeTeamTool';
  job = 'requests' as const;
  optionalOnSelfHosted = true;

  run() {
    return createTool({
      id: 'creativeTeamTool',
      description: `This tool lists the graphic designers and content creators of the team, with the groups (customers) they work for. Use an id as an assignee of the creativeRequestTool`,
      inputSchema: z.object({}),
      mcp: {
        annotations: {
          title: 'List Creative Team',
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        },
      },
      outputSchema: z.object({
        output: z.array(
          z.object({
            id: z.string(),
            name: z.string(),
            roles: z.array(z.string()),
            groups: z
              .array(z.string())
              .describe('Ids of the groups they work for, empty = every group'),
          })
        ),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        const organizationId = JSON.parse(
          (context?.requestContext as any)?.get('organization') as string
        ).id;

        return {
          output: await this._creativesService.getCreativeTeam(organizationId),
        };
      },
    });
  }
}
