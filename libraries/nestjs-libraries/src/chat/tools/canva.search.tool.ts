import { AgentToolInterface } from '@gitroom/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { HttpException, Injectable } from '@nestjs/common';
import { checkAuth } from '@gitroom/nestjs-libraries/chat/auth.context';
import { CanvaService } from '@gitroom/nestjs-libraries/database/prisma/canva/canva.service';

@Injectable()
export class CanvaSearchTool implements AgentToolInterface {
  constructor(private _canvaService: CanvaService) {}
  name = 'canvaSearchTool';
  job = 'canva' as const;
  creative = 'also' as const;
  connection = 'canva';

  run() {
    return createTool({
      id: 'canvaSearchTool',
      description: `Finds templates and designs in the Canva account of the user, the last changed first. Without a query it lists them.
                    Only templates have fields: canvaCreateTool makes a new design from them. A design is brought into the media library with canvaMediaTool.
      `,
      mcp: {
        annotations: {
          title: 'Search Canva',
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: true,
        },
      },
      inputSchema: z.object({
        query: z
          .string()
          .trim()
          .max(255)
          .optional()
          .describe('Words of the title. Leave it out to see all of them'),
      }),
      outputSchema: z.object({
        templates: z
          .array(
            z.object({
              id: z.string(),
              title: z.string(),
              fields: z.array(z.object({ name: z.string(), type: z.string() })),
            })
          )
          .optional(),
        templatesError: z.string().optional(),
        designs: z
          .array(
            z.object({ id: z.string(), title: z.string(), editUrl: z.string() })
          )
          .optional(),
        error: z.string().optional(),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        const requestContext = context?.requestContext as any;
        const userId: string = requestContext?.get('userId');
        try {
          const [templates, { designs }] = await Promise.all([
            // a free Canva plan has no templates, its designs still work
            this._canvaService
              .getTemplates(userId, inputData.query)
              .then((templates) => ({ templates }))
              .catch((err) => {
                if (err instanceof HttpException) {
                  return {
                    templates: [],
                    templatesError: `${err.message} (templates with fields need a paid Canva plan, designs work with every plan)`,
                  };
                }
                throw err;
              }),
            this._canvaService.getDesigns(userId, { query: inputData.query }),
          ]);
          return {
            ...templates,
            designs: designs.map(({ id, title, editUrl }) => ({
              id,
              title,
              editUrl,
            })),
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
