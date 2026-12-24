import { AgentToolInterface } from '@gitroom/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { HttpException, Injectable } from '@nestjs/common';
import { checkAuth } from '@gitroom/nestjs-libraries/chat/auth.context';
import { CreativeDesignsService } from '@gitroom/nestjs-libraries/database/prisma/creatives/creative.designs.service';
import { CreativesService } from '@gitroom/nestjs-libraries/database/prisma/creatives/creatives.service';
import { DESIGN_SIZES } from '@gitroom/nestjs-libraries/dtos/creatives/creative.designs.dto';

export const designOutput = z.object({
  designId: z.string().optional(),
  status: z.string().optional(),
  id: z.string().optional(),
  path: z.string().optional(),
  error: z.string().optional(),
  texts: z
    .array(z.object({ name: z.string(), text: z.string() }))
    .optional()
    .describe('What is written on it, by name'),
});

@Injectable()
export class DesignImageTool implements AgentToolInterface {
  constructor(
    private _designsService: CreativeDesignsService,
    private _creativesService: CreativesService
  ) {}
  name = 'designImageTool';
  creative = 'also' as const;
  optionalOnSelfHosted = true;

  run() {
    return createTool({
      id: 'designImageTool',
      description: `Design a graphic with sharp text, shapes and the logo, colours and fonts of the client: offers, announcements, quotes, tips, greetings, events, price lists, charts. It can also change a design it made before (designId), or put texts over a photo (media).
                    The same look with other texts, for the next slide of a carousel or a saved layout: pass its designId and only texts. That is quick and costs nothing.
                    For a realistic photo, a scene or an illustration without text use generateImageTool instead.
                    It takes up to a few minutes: when the status is "working", call designStatusTool with the designId until it is ready.
      `,
      mcp: {
        annotations: {
          title: 'Design Image',
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: false,
          openWorldHint: true,
        },
      },
      inputSchema: z.object({
        prompt: z
          .string()
          .trim()
          .max(5000)
          .default('')
          .describe(
            'What it shows, with every text, date and price exactly as it has to appear. With a designId only what to change, nothing when only its texts are new'
          ),
        size: z
          .enum(Object.keys(DESIGN_SIZES) as [keyof typeof DESIGN_SIZES])
          .default('square')
          .describe('square 1:1, portrait 4:5, story 9:16'),
        photo: z
          .boolean()
          .default(true)
          .describe(
            'Whether it may have an AI photo in it, when the design is better with one. False when the user only wants a design'
          ),
        client: z
          .string()
          .optional()
          .describe('Id of the client (group) whose brand it follows'),
        media: z
          .array(z.string())
          .max(5)
          .optional()
          .describe('Ids of images to use in it'),
        designId: z
          .string()
          .uuid()
          .optional()
          .describe('The design to change, or the layout to use'),
        texts: z
          .array(z.object({ name: z.string(), text: z.string() }))
          .max(40)
          .optional()
          .describe(
            'The new texts of the design, by the names it was returned with. An empty text goes away'
          ),
      }),
      outputSchema: designOutput,
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        const requestContext = context?.requestContext as any;
        const org = JSON.parse(requestContext?.get('organization') as string);
        if (!inputData.prompt && !(inputData.designId && inputData.texts)) {
          return { error: 'Say what it shows, or give a designId and texts' };
        }
        try {
          const viewer =
            requestContext?.get('creativeViewer') ||
            (await this._creativesService.agentViewer(org.id));
          const { id } = await this._designsService.createDesign(viewer, org, {
            prompt: inputData.prompt,
            size: inputData.size,
            method: inputData.photo ? 'auto' : 'design',
            customerId: inputData.client,
            mediaIds: inputData.media,
            designId: inputData.designId,
            texts: inputData.texts,
          });
          return await this._designsService.waitForDesign(viewer, id);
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
