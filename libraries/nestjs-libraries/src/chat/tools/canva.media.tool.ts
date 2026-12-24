import { AgentToolInterface } from '@gitroom/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { HttpException, Injectable } from '@nestjs/common';
import { checkAuth } from '@gitroom/nestjs-libraries/chat/auth.context';
import { CanvaService } from '@gitroom/nestjs-libraries/database/prisma/canva/canva.service';
import {
  CANVA_FORMATS,
  CANVA_ID,
} from '@gitroom/nestjs-libraries/dtos/canva/canva.dto';

export const canvaOutput = z.object({
  canvaId: z.string().optional(),
  editUrl: z.string().optional(),
  status: z.string().optional(),
  exportId: z.string().optional(),
  id: z.string().optional(),
  path: z.string().optional(),
  pages: z.array(z.object({ id: z.string(), path: z.string() })).optional(),
  error: z.string().optional(),
});

// how the answer shows the files of a design, also while Canva is busy
export const canvaMedia = ({
  exportId,
  media,
}: Awaited<ReturnType<CanvaService['bringDesign']>>) => ({
  ...(media.length ? { status: 'ready' } : { status: 'working', exportId }),
  id: media[0]?.id,
  path: media[0]?.path,
  ...(media.length > 1
    ? { pages: media.map(({ id, path }) => ({ id, path })) }
    : {}),
});

@Injectable()
export class CanvaMediaTool implements AgentToolInterface {
  constructor(private _canvaService: CanvaService) {}
  name = 'canvaMediaTool';
  job = 'canva' as const;
  creative = 'also' as const;
  connection = 'canva';

  run() {
    return createTool({
      id: 'canvaMediaTool',
      description: `Brings a design from the Canva of the user into the media library as it is now, and returns the id and path of the files. More pages give one image for each page (pages).
                    When the status is "working", call it again with the same canvaId and format, and the exportId, until it is ready.
      `,
      mcp: {
        annotations: {
          title: 'Canva To Media',
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: false,
          openWorldHint: true,
        },
      },
      inputSchema: z.object({
        canvaId: z
          .string()
          .regex(CANVA_ID)
          .describe('Id of the design in Canva, not of a template'),
        format: z
          .enum(CANVA_FORMATS)
          .default('png')
          .describe('png for images, pdf for a document, mp4 for a video'),
        exportId: z
          .string()
          .regex(CANVA_ID)
          .optional()
          .describe('Only to go on with one that was still working'),
      }),
      outputSchema: canvaOutput,
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        const requestContext = context?.requestContext as any;
        const org = JSON.parse(requestContext?.get('organization') as string);
        const { canvaId, format, exportId } = inputData;
        try {
          return {
            canvaId,
            ...canvaMedia(
              await this._canvaService.bringDesign(
                org.id,
                requestContext?.get('userId'),
                { designId: canvaId, format },
                exportId
              )
            ),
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
