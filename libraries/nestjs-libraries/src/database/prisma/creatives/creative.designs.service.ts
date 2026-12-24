import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Organization } from '@prisma/client';
import { execFile } from 'child_process';
import dayjs from 'dayjs';
import { existsSync } from 'fs';
import { chown, mkdtemp, readFile, rm, writeFile } from 'fs/promises';
import { uniq, uniqBy } from 'lodash';
import { socialIntegrationList } from '@gitroom/nestjs-libraries/integrations/integration.manager';
import { tmpdir } from 'os';
import { extname, join, resolve, sep } from 'path';
import sharp from 'sharp';
import {
  CreativeDesignsRepository,
  DesignRow,
} from '@gitroom/nestjs-libraries/database/prisma/creatives/creative.designs.repository';
import { MediaService } from '@gitroom/nestjs-libraries/database/prisma/media/media.service';
import { SubscriptionService } from '@gitroom/nestjs-libraries/database/prisma/subscriptions/subscription.service';
import {
  ClientBrandDto,
  CreateDesignDto,
  DESIGN_SIZES,
} from '@gitroom/nestjs-libraries/dtos/creatives/creative.designs.dto';
import { getSsrfSafeDispatcher } from '@gitroom/nestjs-libraries/dtos/webhooks/ssrf.safe.dispatcher';
import {
  getAiConnection,
  getImageConnection,
} from '@gitroom/nestjs-libraries/openai/ai.connection';
import { getAiProvider } from '@gitroom/nestjs-libraries/openai/ai.providers';
import { generationError } from '@gitroom/nestjs-libraries/openai/generation.error';
import { hasExtension } from '@gitroom/helpers/utils/has.extension';
import { OpenaiService } from '@gitroom/nestjs-libraries/openai/openai.service';
import { UploadFactory } from '@gitroom/nestjs-libraries/upload/upload.factory';
import {
  canAccessCustomer,
  CreativeViewer,
} from '@gitroom/nestjs-libraries/user/creative.member';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { fileTypeFromBuffer } = require('file-type');

// Google fonts of var/fonts, for every client. Its files can be used freely,
// also without the internet
const FONTS: Record<string, string[]> = {
  Inter: ['Inter.ttf'],
  'Inter Tight': ['InterTight.ttf'],
  'DM Sans': ['DMSans.ttf'],
  Figtree: ['Figtree.ttf'],
  Montserrat: ['Montserrat.ttf'],
  Outfit: ['Outfit.ttf'],
  Poppins: [
    'Poppins-Regular.ttf',
    'Poppins-Medium.ttf',
    'Poppins-SemiBold.ttf',
    'Poppins-Bold.ttf',
    'Poppins-ExtraBold.ttf',
  ],
  'Space Grotesk': ['SpaceGrotesk.ttf'],
  Anton: ['Anton-Regular.ttf'],
  'Bebas Neue': ['BebasNeue-Regular.ttf'],
  Oswald: ['Oswald.ttf'],
  'DM Serif Display': ['DMSerifDisplay-Regular.ttf'],
  Lora: ['Lora.ttf'],
  'Playfair Display': ['PlayfairDisplay.ttf', 'PlayfairDisplay-Italic.ttf'],
  Caveat: ['Caveat.ttf'],
  // also Hindi and Marathi
  'Baloo 2': ['Baloo2.ttf'],
  Mukta: [
    'Mukta-Regular.ttf',
    'Mukta-Medium.ttf',
    'Mukta-SemiBold.ttf',
    'Mukta-Bold.ttf',
  ],
  'Tiro Devanagari Marathi': ['TiroDevanagariMarathi-Regular.ttf'],
};
const FONT_MIMES = ['font/ttf', 'font/otf', 'font/woff', 'font/woff2'];
const MAX_FONTS = 12;
// from the name of the file, the longer names first
const FONT_WEIGHTS: [RegExp, string][] = [
  [/variable|\[.*wght.*\]|(^|[-_ ])vf($|[-_ ])/i, '100 900'],
  [/thin|hairline/i, '100'],
  [/(extra|ultra)[-_ ]?light/i, '200'],
  [/(semi|demi)[-_ ]?bold/i, '600'],
  [/(extra|ultra)[-_ ]?bold/i, '800'],
  [/light/i, '300'],
  [/medium/i, '500'],
  [/black|heavy/i, '900'],
  [/bold/i, '700'],
  [/regular|normal|book/i, '400'],
];

const WORKING_MINUTES = 12;
const MAX_WORKING = 3;
const KEEP_DAYS = 30;
const MAX_HTML = 300 * 1024;
const NOBODY = 65534;
// what the assistant reads about a client, and for how many of them
const MAX_BRIEF_TEXT = 2000;
const MAX_BRIEF_CLIENTS = 3;
const NO_BROWSER =
  'This server has no browser to make designs with. Update QueueUp, or set CHROMIUM_PATH';
// A browser prints no background of the page itself in a frame: then it is on
// the body, or behind it when the design has it on html
const PRINT_STYLE =
  '@media print{*{print-color-adjust:exact!important}html{background:#fff}html::before{content:"";position:absolute;inset:0;z-index:-1;background:inherit}}';
// for an image the page names but was not given
const EMPTY_IMAGE =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

interface DesignImage {
  name: string;
  path: string;
}

interface FontFace {
  family: string;
  weight: string;
  italic: boolean;
  mime: string;
  data: Buffer | Uint8Array;
}

@Injectable()
export class CreativeDesignsService {
  private storage = UploadFactory.createStorage();
  // a browser takes a few hundred MB, so one at a time
  private _rendering: Promise<unknown> = Promise.resolve();

  constructor(
    private _designsRepository: CreativeDesignsRepository,
    private _mediaService: MediaService,
    private _subscriptionService: SubscriptionService,
    private _openAi: OpenaiService
  ) {}

  private browser() {
    return [
      process.env.CHROMIUM_PATH,
      '/usr/bin/chromium-headless-shell',
      '/usr/bin/chromium',
      '/usr/bin/google-chrome',
    ].find((path) => path && existsSync(path));
  }

  // what this server can make, and whose name goes on the button
  getSetup() {
    const text = getAiConnection();
    return {
      configured: !!text,
      design: !!text && !!this.browser(),
      picture: !!getImageConnection(),
      name: (text && getAiProvider(text.provider)?.name) || null,
      fonts: Object.keys(FONTS),
    };
  }

  private view(design: DesignRow) {
    const stale = dayjs(design.createdAt).isBefore(
      dayjs().subtract(WORKING_MINUTES, 'minute')
    );
    return {
      id: design.id,
      customerId: design.customerId,
      prompt: design.prompt,
      width: design.width,
      height: design.height,
      status: design.path
        ? ('ready' as const)
        : design.error || stale
        ? ('failed' as const)
        : ('working' as const),
      path: design.path,
      mediaId: design.mediaId,
      error:
        design.error ||
        (!design.path && stale ? 'It took too long, please try again' : null),
    };
  }

  private async load(viewer: CreativeViewer, id: string) {
    const design = await this._designsRepository.getDesign(viewer.orgId, id);
    if (
      !design ||
      (viewer.creativeOnly && design.createdById !== viewer.userId)
    ) {
      throw new NotFoundException('Design not found');
    }
    return design;
  }

  async getDesign(viewer: CreativeViewer, id: string) {
    return this.view(await this.load(viewer, id));
  }

  // Making one takes up to a few minutes, longer than a request can stay open:
  // it goes on after the answer and the caller asks how it is going
  // All that the assistant has to know: the business and the brand of the
  // client, and the channels it writes for. It comes with every message, so it
  // is short, and never different for the same channels.
  async getBrief(viewer: CreativeViewer, channelIds: string[]) {
    const channels = channelIds.length
      ? (
          await this._designsRepository.getChannels(viewer.orgId, channelIds)
        ).map(({ customer, ...channel }) => ({
          ...channel,
          customer: customer?.deletedAt ? null : customer,
        }))
      : [];
    const clients = uniqBy(
      channels.flatMap((p) => p.customer || []),
      'id'
    );
    const line = (label: string, value?: string | null) =>
      value?.trim()
        ? [`${label}: ${value.trim().slice(0, MAX_BRIEF_TEXT)}`]
        : [];
    const channelLines = (customerId?: string) =>
      channels
        .filter((p) => p.customer?.id === customerId)
        .map((p) => {
          const settings = JSON.parse(p.additionalSettings || '[]');
          const platform = socialIntegrationList.find(
            (s) => s.identifier === p.providerIdentifier
          );
          return `- ${p.customName || p.name} (${
            p.providerIdentifier
          }, id ${p.id}): up to ${platform?.maxLength(settings)} characters`;
        });

    return [
      ...clients.flatMap((p) => [
        `Client: ${p.name} (id ${p.id})`,
        // with many clients at once, the user first says who it is for
        ...(clients.length > MAX_BRIEF_CLIENTS
          ? []
          : [
              ...line('Business', p.about),
              ...line('Website', p.website),
              ...line('Brand guidelines', p.brandNotes),
              ...line('Colours', p.brandColors.join(', ')),
              ...line(
                'Fonts',
                uniq([p.headingFont, p.textFont].filter(Boolean)).join(', ')
              ),
            ]),
        'Channels:',
        ...channelLines(p.id),
      ]),
      ...(channelLines().length
        ? ['Channels without a client:', ...channelLines()]
        : []),
      ...(clients.length > MAX_BRIEF_CLIENTS
        ? ['These are many clients: ask which one it is for.']
        : []),
    ].join('\n');
  }

  async createDesign(
    viewer: CreativeViewer,
    org: Organization,
    body: CreateDesignDto
  ) {
    const previous = body.designId
      ? await this.load(viewer, body.designId)
      : undefined;
    if (previous && !previous.path) {
      throw new BadRequestException('The design to change is not ready');
    }
    const method = previous?.method || body.method || 'auto';
    const customerId = previous ? previous.customerId : body.customerId || null;
    const setup = this.getSetup();
    if (method === 'picture' ? !setup.picture : !setup.design) {
      throw new BadRequestException(
        method === 'picture'
          ? 'Images are not set up yet. The admin can add a service for them in Settings → AI assistant'
          : !setup.configured
          ? 'AI is not set up yet. The admin can do that in Settings → AI assistant'
          : NO_BROWSER
      );
    }
    if (customerId && !canAccessCustomer(viewer, customerId)) {
      throw new BadRequestException('Client not found');
    }
    const brand = customerId
      ? await this._designsRepository.getBrand(viewer.orgId, customerId)
      : null;
    if (customerId && !brand && !previous) {
      throw new BadRequestException('Client not found');
    }

    const photoIds = uniq(body.mediaIds || []);
    const files = await this._designsRepository.getImages(viewer.orgId, [
      ...photoIds,
      ...(brand?.logoId ? [brand.logoId] : []),
    ]);
    const pathOf = (id?: string | null) => files.find((p) => p.id === id)?.path;
    if (photoIds.some((id) => !pathOf(id))) {
      throw new BadRequestException('Media not found');
    }
    this.onlyImages(files);

    if (
      (await this._designsRepository.countWorking(
        viewer.orgId,
        dayjs().subtract(WORKING_MINUTES, 'minute').toDate()
      )) >= MAX_WORKING
    ) {
      throw new BadRequestException(
        `${MAX_WORKING} designs are being made right now, wait for one of them`
      );
    }

    const kept = ((previous?.images as unknown as DesignImage[]) || []).filter(
      (p) => p.name !== 'logo'
    );
    const logo = pathOf(brand?.logoId);
    const photos = kept.filter((p) => p.name.startsWith('photo')).length;
    const { width, height } = previous || DESIGN_SIZES[body.size || 'square'];
    const design = await this._designsRepository.createDesign({
      organizationId: viewer.orgId,
      customerId,
      createdById: viewer.userId || null,
      prompt: body.prompt,
      method,
      width,
      height,
      images: [
        ...(logo ? [{ name: 'logo', path: logo }] : []),
        ...kept,
        ...photoIds.map((id, index) => ({
          name: `photo${photos + index + 1}`,
          path: pathOf(id)!,
        })),
      ] as any,
    });

    this.make(org, design, brand, previous).catch(async (err) => {
      const readable = generationError(err);
      if (readable.getStatus() >= 500) {
        console.error('Could not make a design:', err);
      }
      await this._designsRepository
        .updateDesign(design.id, {
          error:
            readable.getStatus() >= 500
              ? 'It could not be made, please try again'
              : readable.message,
        })
        .catch((e) => console.error('Could not save a failed design:', e));
    });
    this.deleteOldDesigns().catch((err) => {
      console.error('Could not clean up old designs:', err);
    });

    return this.view(design);
  }

  private async make(
    org: Organization,
    design: DesignRow,
    brand: Awaited<ReturnType<CreativeDesignsRepository['getBrand']>>,
    previous?: DesignRow
  ) {
    const enforce = !!process.env.STRIPE_PUBLISHABLE_KEY;
    const { width, height } = design;
    if (design.method === 'picture') {
      const prompt = previous
        ? `${previous.prompt}\n\nChange compared to the last picture: ${design.prompt}`
        : design.prompt;
      const picture = await this.picture(
        org,
        `${prompt}${
          brand?.brandNotes ? `\n\nStyle of the brand: ${brand.brandNotes}` : ''
        }\n\nKeep everything important away from the edges.`,
        height > width
      );
      return this._designsRepository.updateDesign(design.id, {
        // everything that was asked for so far, for the next change
        prompt,
        path: await this.store(
          await sharp(picture)
            .resize(width, height, { fit: 'cover' })
            .png()
            .toBuffer()
        ),
      });
    }

    const images = design.images as unknown as DesignImage[];
    const canPhoto = design.method === 'auto' && !!getImageConnection();
    const fontNames = uniq([
      brand?.headingFont,
      brand?.textFont,
      ...(brand?.fonts || []).map((p) => p.family),
      ...Object.keys(FONTS),
    ]).filter((p) => p);
    const brief = [
      `Size: ${width}x${height} px.`,
      `What it should show:\n${
        previous?.html ? previous.prompt : design.prompt
      }`,
      ...(brand
        ? [
            `Brand: ${brand.name}${brand.website ? ` (${brand.website})` : ''}`,
            ...(brand.about ? [`About the brand: ${brand.about}`] : []),
            ...(brand.brandNotes ? [`Brand notes: ${brand.brandNotes}`] : []),
            ...(brand.brandColors.length
              ? [`Brand colours: ${brand.brandColors.join(', ')}`]
              : []),
            ...(brand.headingFont
              ? [`Font of the headings: ${brand.headingFont}`]
              : []),
            ...(brand.textFont
              ? [`Font of all other text: ${brand.textFont}`]
              : []),
          ]
        : []),
      `Fonts that are installed, no other ones work: ${fontNames.join(', ')}.`,
      `Images you are given, attached in this order: ${
        images.map((p) => `asset:${p.name}`).join(', ') || 'none'
      }.`,
      ...(previous?.html
        ? [
            `This is the page you made before, the last attached image shows how it looks:\n${previous.html}`,
            `Change this and leave the rest as it is, then answer with the whole page: ${design.prompt}`,
          ]
        : []),
    ].join('\n\n');

    const files = await Promise.all(
      images.map(async (p) => ({ ...p, data: await this.read(p.path) }))
    );
    const seen = await Promise.all(
      [
        ...files.map((p) => p.data),
        ...(previous?.html && previous.path
          ? [await this.read(previous.path)]
          : []),
      ].map((p) => this.dataUrl(p, 768))
    );

    const write = async (withPhoto: boolean) => {
      const { html, photo } = await this._openAi.writeDesign(
        `${brief}\n\n${
          withPhoto
            ? 'You may ask for one photo.'
            : 'You can not ask for a photo, make it with type, shapes and the given images.'
        }`,
        seen
      );
      if (html.length > MAX_HTML) {
        throw new BadRequestException(
          'The design is too complex, describe it with fewer elements'
        );
      }
      return { html, photo: withPhoto ? photo : undefined };
    };

    // the image is part of what the credit is for
    const { html, image, used } = await this._subscriptionService.useCredit(
      org,
      'ai_images',
      async () => {
        let { html, photo } = await write(canPhoto);
        let used = files;
        if (photo) {
          try {
            const data = await this.picture(org, photo, height > width);
            used = [
              ...files.filter((p) => p.name !== 'ai'),
              { name: 'ai', path: await this.store(data), data },
            ];
          } catch (err) {
            // no credit left, or the image service refused: a design without
            console.error('Could not make the photo of a design:', err);
            ({ html } = await write(false));
          }
        }
        return {
          html,
          used,
          image: await this.render(
            await this.compose(html, used, design),
            width,
            height
          ),
        };
      },
      enforce
    );
    return this._designsRepository.updateDesign(design.id, {
      // the whole brief stays with it, for the next change
      prompt: previous?.html
        ? `${previous.prompt}\n\nChanged later: ${design.prompt}`
        : design.prompt,
      html,
      images: used.map(({ name, path }) => ({ name, path })),
      path: await this.store(image),
    });
  }

  // the page of a design, with its images and fonts inside
  private async compose(
    html: string,
    files: { name: string; data: Buffer }[],
    {
      width,
      height,
      organizationId,
      customerId,
    }: Pick<DesignRow, 'width' | 'height' | 'organizationId' | 'customerId'>
  ) {
    const urls = new Map(
      await Promise.all(
        files
          .filter((p) => html.includes(`asset:${p.name}`))
          .map(async (p) => [p.name, await this.dataUrl(p.data, 1600)] as const)
      )
    );
    return this.page(
      html.replace(
        /asset:([a-z0-9]+)/gi,
        (all, name) => urls.get(name.toLowerCase()) || EMPTY_IMAGE
      ),
      width,
      height,
      await this.fontsOf(html, organizationId, customerId)
    );
  }

  // for a program that needs the files of images in the media library
  async readImages(viewer: CreativeViewer, ids: string[]) {
    const files = await this._designsRepository.getImages(viewer.orgId, ids);
    if (ids.some((id) => !files.some((p) => p.id === id))) {
      throw new BadRequestException('Media not found');
    }
    this.onlyImages(files);
    return new Map(
      await Promise.all(
        files.map(async (p) => [p.id, await this.read(p.path)] as const)
      )
    );
  }

  // with real texts and shapes, for a program that can edit them
  async getPdf(viewer: CreativeViewer, id: string) {
    const design = await this.load(viewer, id);
    if (!design.path) {
      throw new BadRequestException('The design is not ready yet');
    }
    if (!this.browser()) {
      throw new BadRequestException(NO_BROWSER);
    }
    const files = design.html
      ? (design.images as unknown as DesignImage[])
      : [{ name: 'picture', path: design.path }];
    return {
      title: design.prompt,
      pdf: await this.render(
        await this.compose(
          design.html ||
            '<body><img src="asset:picture" style="display:block;width:100%;height:100%"></body>',
          await Promise.all(
            files.map(async (p) => ({ ...p, data: await this.read(p.path) }))
          ),
          design
        ),
        design.width,
        design.height,
        true
      ),
    };
  }

  private async picture(org: Organization, prompt: string, vertical: boolean) {
    return Buffer.from(
      await this._mediaService.generateImage(prompt, org, false, vertical),
      'base64'
    );
  }

  // before they are read, a video can be very large
  private onlyImages(files: { path: string }[]) {
    if (
      files.some((p) =>
        ['mp4', 'mov', 'pdf'].some((type) => hasExtension(p.path, type))
      )
    ) {
      throw new BadRequestException('Only images can be used in a design');
    }
  }

  private store(image: Buffer) {
    return this.storage.uploadSimple(
      `data:image/png;base64,${image.toString('base64')}`
    );
  }

  private async read(path: string): Promise<Buffer> {
    const own = `${process.env.FRONTEND_URL}/uploads/`;
    if (path.startsWith(own) && process.env.UPLOAD_DIRECTORY) {
      const base = resolve(process.env.UPLOAD_DIRECTORY);
      const file = resolve(base, path.slice(own.length));
      if (!file.startsWith(base + sep)) {
        throw new BadRequestException('Media not found');
      }
      return readFile(file);
    }
    const response = await fetch(path, {
      // @ts-ignore — undici option, not in lib.dom fetch types
      dispatcher: getSsrfSafeDispatcher(),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) {
      throw new BadRequestException('A file of the design could not be read');
    }
    return Buffer.from(await response.arrayBuffer());
  }

  private async dataUrl(data: Buffer, size: number) {
    try {
      const small = sharp(data)
        .rotate()
        .resize(size, size, { fit: 'inside', withoutEnlargement: true });
      const { hasAlpha } = await sharp(data).metadata();
      return hasAlpha
        ? `data:image/png;base64,${(await small.png().toBuffer()).toString(
            'base64'
          )}`
        : `data:image/jpeg;base64,${(
            await small.jpeg({ quality: 88 }).toBuffer()
          ).toString('base64')}`;
    } catch (err) {
      throw new BadRequestException('Only images can be used in a design');
    }
  }

  // the fonts the page names, from the files of the client or the shared ones
  private async fontsOf(
    html: string,
    orgId: string,
    customerId: string | null
  ): Promise<FontFace[]> {
    const text = html.toLowerCase();
    const used = (family: string) => text.includes(family.toLowerCase());
    const own = (
      customerId
        ? await this._designsRepository.getFontFiles(orgId, customerId)
        : []
    ).filter((p) => used(p.family));
    // the backend starts in apps/backend
    const folder = ['var/fonts', '../../var/fonts']
      .map((p) => resolve(p))
      .find((p) => existsSync(p));
    const shared = await Promise.all(
      Object.keys(FONTS)
        .filter(
          (family) =>
            folder && used(family) && !own.some((p) => p.family === family)
        )
        .flatMap((family) => FONTS[family].map((file) => ({ family, file })))
        .map(async ({ family, file }) => ({
          family,
          // a file without a style in its name has every weight
          weight: /-(?!Italic)/.test(file) ? this.weightOf(file) : '100 900',
          italic: /italic/i.test(file),
          mime: 'font/ttf',
          data: await readFile(join(folder!, file)),
        }))
    );
    return [...own, ...shared];
  }

  private weightOf(name: string) {
    // the last part first, the family can have such a word in its name too
    return (
      [name.split(/[-_ ]/).pop()!, name]
        .map((p) => FONT_WEIGHTS.find(([pattern]) => pattern.test(p))?.[1])
        .find((p) => p) || '400'
    );
  }

  // What the AI wrote goes in a frame without any rights: no scripts, no
  // requests and no files of the server, only what is inside of the page
  private page(html: string, width: number, height: number, fonts: FontFace[]) {
    const style = `<meta charset="utf-8"><style>${fonts
      .map(
        (p) =>
          `@font-face{font-family:"${p.family}";font-weight:${
            p.weight
          };font-style:${p.italic ? 'italic' : 'normal'};src:url(data:${
            p.mime
          };base64,${Buffer.from(p.data).toString('base64')})}`
      )
      .join(
        ''
      )}html,body{margin:0;width:${width}px;height:${height}px;overflow:hidden}${PRINT_STYLE}</style>`;
    const head = /<head[^>]*>/i;
    const page = head.test(html)
      ? html.replace(head, (tag) => tag + style)
      : `<!doctype html><html><head>${style}</head>${html}`;

    return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:"><style>@page{size:${width}px ${height}px;margin:0}html,body{margin:0;overflow:hidden}iframe{display:block;border:0;width:${width}px;height:${height}px}</style></head><body><iframe sandbox="" srcdoc="${page
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')}"></iframe></body></html>`;
  }

  private render(page: string, width: number, height: number, pdf = false) {
    const next = this._rendering.then(() =>
      this.print(page, width, height, pdf)
    );
    this._rendering = next.catch(() => {});
    return next;
  }

  private async print(
    page: string,
    width: number,
    height: number,
    pdf: boolean
  ) {
    const folder = await mkdtemp(join(tmpdir(), 'design-'));
    const file = join(folder, 'page.html');
    const result = join(folder, pdf ? 'design.pdf' : 'design.png');
    // the browser runs as nobody, with nothing of the environment
    const root = process.getuid?.() === 0;
    try {
      await writeFile(file, page);
      if (root) {
        await chown(folder, NOBODY, NOBODY);
        await chown(file, NOBODY, NOBODY);
      }
      await new Promise<void>((done, failed) =>
        execFile(
          this.browser()!,
          [
            '--headless',
            // a container has no user namespaces for it
            '--no-sandbox',
            '--disable-gpu',
            '--disable-dev-shm-usage',
            '--disable-extensions',
            '--no-first-run',
            '--hide-scrollbars',
            '--force-device-scale-factor=1',
            '--host-resolver-rules=MAP * ~NOTFOUND',
            '--proxy-server=socks5://127.0.0.1:9',
            '--proxy-bypass-list=<-loopback>',
            `--user-data-dir=${join(folder, 'profile')}`,
            `--window-size=${width},${height}`,
            ...(pdf
              ? ['--no-pdf-header-footer', `--print-to-pdf=${result}`]
              : [`--screenshot=${result}`]),
            `file://${file}`,
          ],
          {
            timeout: 60000,
            killSignal: 'SIGKILL',
            cwd: folder,
            env: { PATH: process.env.PATH, HOME: folder, LANG: 'C.UTF-8' },
            ...(root ? { uid: NOBODY, gid: NOBODY } : {}),
          },
          (err) => (err ? failed(err) : done())
        )
      );
      if (pdf) {
        return await readFile(result);
      }
      return await sharp(await readFile(result))
        .extract({ left: 0, top: 0, width, height })
        .png()
        .toBuffer();
    } finally {
      await rm(folder, { recursive: true, force: true }).catch(() => {});
    }
  }

  // an image of the media library from then on
  async saveDesign(
    viewer: CreativeViewer,
    id: string
  ): Promise<{ id: string; path: string }> {
    const design = await this.load(viewer, id);
    if (!design.path) {
      throw new BadRequestException('The design is not ready yet');
    }
    if (design.mediaId) {
      const [saved] = await this._designsRepository.getImages(viewer.orgId, [
        design.mediaId,
      ]);
      if (saved) {
        return saved;
      }
    }
    const { id: mediaId, path } = await this._mediaService.saveFile(
      viewer.orgId,
      design.path.split('/').pop()!,
      design.path,
      `${design.prompt.split('\n')[0].slice(0, 60)}.png`
    );
    // two requests at once, the first one is kept
    if (
      !(await this._designsRepository.setMedia(
        design.id,
        mediaId,
        design.mediaId
      ))
    ) {
      await this._mediaService.deleteMedia(viewer.orgId, mediaId);
      return this.saveDesign(viewer, id);
    }
    return { id: mediaId, path };
  }

  // for the assistant and MCP clients: waits a while, then tells it to ask
  // again
  async waitForDesign(viewer: CreativeViewer, id: string) {
    const until = Date.now() + 40000;
    while (true) {
      const design = await this.getDesign(viewer, id);
      if (design.status === 'failed') {
        return { designId: id, error: design.error! };
      }
      if (design.status === 'ready') {
        const media = await this.saveDesign(viewer, id);
        return { designId: id, status: 'ready', ...media };
      }
      if (Date.now() > until) {
        return { designId: id, status: 'working' };
      }
      await new Promise((done) => setTimeout(done, 1500));
    }
  }

  private async deleteOldDesigns() {
    const before = dayjs().subtract(KEEP_DAYS, 'day').toDate();
    const old = await this._designsRepository.getOldDesigns(before, 50);
    if (!old.length) {
      return;
    }
    // a changed design has the photo of the one before
    const kept = (
      await this._designsRepository.getKeptImages(
        uniq(old.map((p) => p.organizationId)),
        before
      )
    )
      .flatMap((p) => p.images as unknown as DesignImage[])
      .map((p) => p.path);
    for (const design of old) {
      const files = [
        ...(design.path && !design.mediaId ? [design.path] : []),
        ...(design.images as unknown as DesignImage[])
          .filter((p) => p.name === 'ai' && !kept.includes(p.path))
          .map((p) => p.path),
      ];
      for (const file of files) {
        await this.storage.removeFile(file).catch(() => {});
      }
    }
    await this._designsRepository.deleteDesigns(old.map((p) => p.id));
  }

  private async clientBrand(viewer: CreativeViewer, customerId: string) {
    const brand = canAccessCustomer(viewer, customerId)
      ? await this._designsRepository.getBrand(viewer.orgId, customerId)
      : null;
    if (!brand) {
      throw new NotFoundException('Client not found');
    }
    return brand;
  }

  private onlyManagers(viewer: CreativeViewer) {
    if (viewer.creativeOnly) {
      throw new ForbiddenException('Only a social media manager can do this');
    }
  }

  async getBrand(viewer: CreativeViewer, customerId: string) {
    const brand = await this.clientBrand(viewer, customerId);
    const [logo] = brand.logoId
      ? await this._designsRepository.getImages(viewer.orgId, [brand.logoId])
      : [];
    return {
      logo: logo || null,
      colors: brand.brandColors,
      headingFont: brand.headingFont,
      textFont: brand.textFont,
      fonts: brand.fonts,
      defaultFonts: Object.keys(FONTS),
    };
  }

  async updateBrand(
    viewer: CreativeViewer,
    customerId: string,
    body: ClientBrandDto
  ) {
    this.onlyManagers(viewer);
    const brand = await this.clientBrand(viewer, customerId);
    if (body.logoId) {
      const logo = await this._designsRepository.getImages(viewer.orgId, [
        body.logoId,
      ]);
      if (!logo.length) {
        throw new BadRequestException('Media not found');
      }
      this.onlyImages(logo);
    }
    const fonts = [...Object.keys(FONTS), ...brand.fonts.map((p) => p.family)];
    for (const font of [body.headingFont, body.textFont]) {
      if (font && !fonts.includes(font)) {
        throw new BadRequestException(`The font ${font} is not available`);
      }
    }
    await this._designsRepository.updateBrand(viewer.orgId, customerId, {
      logoId: body.logoId || null,
      brandColors: body.colors,
      headingFont: body.headingFont || null,
      textFont: body.textFont || null,
    });
    return this.getBrand(viewer, customerId);
  }

  // The family and the weight come from the name of the file, the way
  // foundries name them: Gilroy-Bold.otf
  async addFont(
    viewer: CreativeViewer,
    customerId: string,
    file?: { originalname: string; buffer: Buffer }
  ) {
    this.onlyManagers(viewer);
    await this.clientBrand(viewer, customerId);
    const type = file && (await fileTypeFromBuffer(file.buffer));
    if (!type || !FONT_MIMES.includes(type.mime)) {
      throw new BadRequestException(
        'This is not a font file. Upload a TTF, OTF, WOFF or WOFF2 file'
      );
    }
    if (
      (await this._designsRepository.countFonts(viewer.orgId, customerId)) >=
      MAX_FONTS
    ) {
      throw new BadRequestException(
        `A client can have ${MAX_FONTS} font files, remove one first`
      );
    }
    const name = file!.originalname.slice(
      0,
      -extname(file!.originalname).length || undefined
    );
    const family =
      name
        .replace(/\[.*?\]/g, ' ')
        .replace(
          /[-_ ]?(variable(font)?|vf|(extra|ultra|semi|demi)?[-_ ]?(bold|light)|thin|hairline|medium|black|heavy|regular|book|italic|oblique|webfont|wght|opsz)(?=$|[-_ ]|italic|oblique|variable)/gi,
          ' '
        )
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim()
        .slice(0, 60) || 'Brand font';

    return this._designsRepository.addFont({
      organizationId: viewer.orgId,
      customerId,
      family,
      weight: this.weightOf(name),
      italic: /italic|oblique/i.test(name),
      mime: type.mime,
      data: file!.buffer,
    });
  }

  async deleteFont(viewer: CreativeViewer, customerId: string, id: string) {
    this.onlyManagers(viewer);
    await this.clientBrand(viewer, customerId);
    await this._designsRepository.deleteFont(viewer.orgId, customerId, id);
    const brand = await this.clientBrand(viewer, customerId);
    const known = (font: string | null) =>
      !!font && (font in FONTS || brand.fonts.some((p) => p.family === font));
    // a font that is gone can't stay chosen
    await this._designsRepository.updateBrand(viewer.orgId, customerId, {
      ...(known(brand.headingFont) ? {} : { headingFont: null }),
      ...(known(brand.textFont) ? {} : { textFont: null }),
    });
    return this.getBrand(viewer, customerId);
  }
}
