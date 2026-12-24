import { AgentToolInterface } from '@gitroom/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { HttpException, Injectable } from '@nestjs/common';
import { checkAuth } from '@gitroom/nestjs-libraries/chat/auth.context';
import { CanvaService } from '@gitroom/nestjs-libraries/database/prisma/canva/canva.service';
import {
  canvaMedia,
  canvaOutput,
} from '@gitroom/nestjs-libraries/chat/tools/canva.media.tool';
import { CANVA_ID } from '@gitroom/nestjs-libraries/dtos/canva/canva.dto';
import { CreativeDesignsService } from '@gitroom/nestjs-libraries/database/prisma/creatives/creative.designs.service';
import { CreativesService } from '@gitroom/nestjs-libraries/database/prisma/creatives/creatives.service';

@Injectable()
export class CanvaCreateTool implements AgentToolInterface {
  constructor(
    private _canvaService: CanvaService,
    private _designsService: CreativeDesignsService,
    private _creativesService: CreativesService
  ) {}
  name = 'canvaCreateTool';
  job = 'canva' as const;
  creative = 'also' as const;
  connection = 'canva';

  run() {
    return createTool({
      id: 'canvaCreateTool',
      description: `Makes a new design in the Canva account of the user, in one of two ways:
                    - templateId: from a template of canvaSearchTool, with your texts and images in its fields. It is brought into the media library too: when the status is "working", go on with canvaMediaTool.
                    - designId: an editable copy of a design of designImageTool. Its image is in the media library already.
                    It never changes something that is in Canva already. Give the user the editUrl.
      `,
      mcp: {
        annotations: {
          title: 'Create In Canva',
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: false,
          openWorldHint: true,
        },
      },
      inputSchema: z.object({
        templateId: z.string().regex(CANVA_ID).optional(),
        designId: z.string().uuid().optional(),
        title: z.string().trim().max(255).optional().describe('Name in Canva'),
        texts: z
          .array(
            z.object({ field: z.string(), text: z.string().min(1).max(5000) })
          )
          .max(50)
          .optional()
          .describe(
            'The text for each text field of the template. Keep it about as short as the name of the field suggests. A field without a value keeps the example text of the template'
          ),
        images: z
          .array(z.object({ field: z.string(), mediaId: z.string() }))
          .max(10)
          .optional()
          .describe(
            'The image for each image field of the template, with ids of the media library'
          ),
      }),
      outputSchema: canvaOutput,
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        const requestContext = context?.requestContext as any;
        const org = JSON.parse(requestContext?.get('organization') as string);
        const userId: string = requestContext?.get('userId');
        const { templateId, designId, title, texts, images } = inputData;
        if (!templateId === !designId) {
          return { error: 'Give a templateId or a designId' };
        }
        // the chat is cut off when nothing comes for a minute (nginx)
        const started = Date.now();
        try {
          const viewer =
            requestContext?.get('creativeViewer') ||
            (await this._creativesService.agentViewer(org.id));
          if (designId) {
            const file = await this._designsService.getPdf(viewer, designId);
            const made = await this._canvaService.importDesign(
              userId,
              title || file.title,
              file.pdf,
              started + 45000
            );
            return {
              canvaId: made.id,
              editUrl: made.editUrl,
              status: 'ready',
            };
          }

          const files = await this._designsService.readImages(
            viewer,
            (images || []).map((p: { mediaId: string }) => p.mediaId)
          );
          const made = await this._canvaService.fillTemplate(userId, {
            templateId: templateId!,
            title,
            texts: Object.fromEntries(
              (texts || []).map((p: { field: string; text: string }) => [
                p.field,
                p.text,
              ])
            ),
            images: Object.fromEntries(
              (images || []).map((p: { field: string; mediaId: string }) => [
                p.field,
                files.get(p.mediaId)!,
              ])
            ),
          });
          const answer = { canvaId: made.id, editUrl: made.editUrl };
          try {
            return {
              ...answer,
              ...canvaMedia(
                await this._canvaService.bringDesign(
                  org.id,
                  userId,
                  { designId: made.id, format: 'png' },
                  undefined,
                  started + 25000
                )
              ),
            };
          } catch (err) {
            // it is in Canva, making it again would give a second one
            if (err instanceof HttpException) {
              return {
                ...answer,
                error: `The design is in Canva, but not in the media library: ${err.message}`,
              };
            }
            throw err;
          }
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
