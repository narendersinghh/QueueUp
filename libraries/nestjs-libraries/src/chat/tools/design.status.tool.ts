import { AgentToolInterface } from '@gitroom/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { HttpException, Injectable } from '@nestjs/common';
import { checkAuth } from '@gitroom/nestjs-libraries/chat/auth.context';
import { designOutput } from '@gitroom/nestjs-libraries/chat/tools/design.image.tool';
import { CreativeDesignsService } from '@gitroom/nestjs-libraries/database/prisma/creatives/creative.designs.service';
import { CreativesService } from '@gitroom/nestjs-libraries/database/prisma/creatives/creatives.service';

@Injectable()
export class DesignStatusTool implements AgentToolInterface {
  constructor(
    private _designsService: CreativeDesignsService,
    private _creativesService: CreativesService
  ) {}
  name = 'designStatusTool';
  creative = 'also' as const;
  optionalOnSelfHosted = true;

  run() {
    return createTool({
      id: 'designStatusTool',
      description: `Waits for a design of designImageTool that is still being made and returns its id and path. Call it again while the status is "working"`,
      mcp: {
        annotations: {
          title: 'Design Status',
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        },
      },
      inputSchema: z.object({
        designId: z.string().uuid(),
      }),
      outputSchema: designOutput,
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        const requestContext = context?.requestContext as any;
        const org = JSON.parse(requestContext?.get('organization') as string);
        try {
          return await this._designsService.waitForDesign(
            requestContext?.get('creativeViewer') ||
              (await this._creativesService.agentViewer(org.id)),
            inputData.designId
          );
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
