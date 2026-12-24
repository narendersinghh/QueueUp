import { AgentToolInterface } from '@gitroom/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { HttpException, Injectable } from '@nestjs/common';
import { isURL } from 'class-validator';
import { CreativesService } from '@gitroom/nestjs-libraries/database/prisma/creatives/creatives.service';
import { CreativeDesignsService } from '@gitroom/nestjs-libraries/database/prisma/creatives/creative.designs.service';
import z from 'zod';
import { checkAuth } from '@gitroom/nestjs-libraries/chat/auth.context';

const font = z
  .string()
  .trim()
  .max(100)
  .optional()
  .describe(
    'One of availableFonts of the result, empty = chosen automatically'
  );

@Injectable()
export class ClientBrandTool implements AgentToolInterface {
  constructor(
    private _creativesService: CreativesService,
    private _designsService: CreativeDesignsService
  ) {}
  name = 'clientBrandTool';
  mcpOnly = true;

  run() {
    return createTool({
      id: 'clientBrandTool',
      description: `Save the website, about text, brand notes, colours, fonts and logos of a client (group). QueueUp uses them for every text and graphic it makes for this client. Only for admins of the workspace.
                    Only what you send is changed, and it replaces what was there. With only the group nothing is changed and you get what is saved now: do that first, show the user what will change and get their confirmation`,
      inputSchema: z.object({
        group: z
          .string()
          .describe('Group (customer) id from the groupList tool'),
        website: z
          .string()
          .trim()
          .max(500)
          .refine((value) => !value || isURL(value), 'Invalid website')
          .optional()
          .describe('Web address of the client, empty = remove it'),
        about: z
          .string()
          .max(10000)
          .optional()
          .describe('What the client does, for whom and where'),
        brandNotes: z
          .string()
          .max(10000)
          .optional()
          .describe(
            'Brand guidelines: tone of voice, style, words to use and to avoid'
          ),
        colors: z
          .array(
            z
              .string()
              .regex(
                /^#([0-9a-f]{3}|[0-9a-f]{6})$/i,
                'Use hex colours like #101ec5'
              )
          )
          .max(6)
          .optional()
          .describe('All brand colours as hex, the main one first'),
        headingFont: font,
        textFont: font,
        logo: z
          .string()
          .optional()
          .describe(
            'Logo for light backgrounds. Id of an image from the mediaListTool or uploadFromUrlTool, empty = remove the logo'
          ),
        logoDark: z
          .string()
          .optional()
          .describe(
            'The same logo for dark backgrounds, usually white. An id like logo, empty = remove it. Designs use the one that is readable'
          ),
      }),
      mcp: {
        annotations: {
          title: 'Save Client Brand',
          readOnlyHint: false,
          destructiveHint: true,
          idempotentHint: true,
          openWorldHint: false,
        },
      },
      outputSchema: z.object({
        output: z
          .object({
            name: z.string(),
            website: z.string().nullish(),
            about: z.string().nullish(),
            brandNotes: z.string().nullish(),
            colors: z.array(z.string()),
            headingFont: z.string().nullish(),
            textFont: z.string().nullish(),
            logo: z.object({ id: z.string(), path: z.string() }).nullish(),
            logoDark: z.object({ id: z.string(), path: z.string() }).nullish(),
            availableFonts: z.array(z.string()),
          })
          .or(z.object({ errors: z.string() })),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        const org = JSON.parse(
          (context?.requestContext as any)?.get('organization') as string
        );
        if (!['ADMIN', 'SUPERADMIN'].includes(org.memberRole)) {
          return {
            output: {
              errors: 'Only an admin of the workspace can change a client',
            },
          };
        }

        try {
          const { group, website, about, brandNotes, ...input } = inputData;
          const viewer = await this._creativesService.agentViewer(org.id);
          const saved = await this._designsService.getBrand(viewer, group);
          // the brand is saved as a whole
          const brand = Object.values(input).some((p) => p !== undefined)
            ? await this._designsService.updateBrand(viewer, group, {
                logoId: saved.logo?.id,
                colors: saved.colors,
                headingFont: saved.headingFont,
                textFont: saved.textFont,
                ...(input.logo !== undefined ? { logoId: input.logo } : {}),
                ...(input.logoDark !== undefined
                  ? { logoDarkId: input.logoDark }
                  : {}),
                ...(input.colors ? { colors: input.colors } : {}),
                ...(input.headingFont !== undefined
                  ? { headingFont: input.headingFont }
                  : {}),
                ...(input.textFont !== undefined
                  ? { textFont: input.textFont }
                  : {}),
              })
            : saved;
          // what is left out stays as it is
          const client = await this._creativesService.updateClient(
            viewer,
            group,
            { website, about, brandNotes }
          );

          return {
            output: {
              name: client.name,
              website: client.website,
              about: client.about,
              brandNotes: client.brandNotes,
              colors: brand.colors,
              headingFont: brand.headingFont,
              textFont: brand.textFont,
              logo: brand.logo,
              logoDark: brand.logoDark,
              availableFonts: [
                ...new Set([
                  ...brand.fonts.map((p) => p.family),
                  ...brand.defaultFonts,
                ]),
              ],
            },
          };
        } catch (err) {
          if (err instanceof HttpException) {
            return { output: { errors: err.message } };
          }
          throw err;
        }
      },
    });
  }
}
