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
import { JSDOM, VirtualConsole } from 'jsdom';
import { escape, partition, uniq, uniqBy } from 'lodash';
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
  DesignTextDto,
  WriteContentDto,
} from '@gitroom/nestjs-libraries/dtos/creatives/creative.designs.dto';
import { getSsrfSafeDispatcher } from '@gitroom/nestjs-libraries/dtos/webhooks/ssrf.safe.dispatcher';
import {
  getAiConnection,
  getDesignConnection,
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
  Archivo: ['Archivo.ttf', 'Archivo-Italic.ttf'],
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
  'Instrument Serif': [
    'InstrumentSerif-Regular.ttf',
    'InstrumentSerif-Italic.ttf',
  ],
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
// new texts for a design take a second or two each, a carousel is that many at
// once
const MAX_FILLING = 30;
const KEEP_DAYS = 30;
const MAX_HTML = 300 * 1024;
const NOBODY = 65534;
// what the assistant reads about a client, and for how many of them
const MAX_BRIEF_TEXT = 2000;
const MAX_BRIEF_CLIENTS = 3;
const MAX_BRIEF_LAYOUTS = 8;
// a channel with less room gets a caption of its own
const SHORT_CAPTION = 1000;
// the texts of a design that has no layout yet
const GRAPHIC_TEXTS = [
  { name: 'headline', about: 'up to 45 characters' },
  { name: 'text', about: 'up to 110 characters' },
];
const NO_BROWSER =
  'This server has no browser to make designs with. Update QueueUp, or set CHROMIUM_PATH';
// A browser prints no background of the page itself in a frame: then it is on
// the body, or behind it when the design has it on html
const PRINT_STYLE =
  '@media print{*{print-color-adjust:exact!important}html{background:#fff}html::before{content:"";position:absolute;inset:0;z-index:-1;background:inherit}}';
// for an image the page names but was not given
const EMPTY_IMAGE =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

// The logos of the client. A page only has asset:logo, the readable one of the
// two takes its place when it is drawn
const LOGOS = ['logo', 'logodark'];
const ANY_LOGO = /asset:logo(dark)?\b/gi;
// more contrast than this makes a logo no better
const FULL_CONTRAST = 4.5;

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
    const design = getDesignConnection();
    return {
      configured: !!text,
      design: !!design && !!this.browser(),
      picture: !!getImageConnection(),
      name: (design && getAiProvider(design.provider)?.name) || null,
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
      layoutName: design.layoutName,
      // what can be written into it without AI
      texts:
        design.path && design.html
          ? this.textsOf(this.dom(design.html).window.document)
          : [],
      error:
        design.error ||
        (!design.path && stale ? 'It took too long, please try again' : null),
    };
  }

  private async load(viewer: CreativeViewer, id: string) {
    const design = await this._designsRepository.getDesign(viewer.orgId, id);
    if (
      !design ||
      (viewer.creativeOnly &&
        design.createdById !== viewer.userId &&
        // the layouts of a client are for everyone who works for it
        !(design.layoutName && this.canUseLayout(viewer, design.customerId)))
    ) {
      throw new NotFoundException('Design not found');
    }
    return design;
  }

  async getDesign(viewer: CreativeViewer, id: string) {
    return this.view(await this.load(viewer, id));
  }

  private canUseLayout(viewer: CreativeViewer, customerId: string | null) {
    return !customerId || canAccessCustomer(viewer, customerId);
  }

  private dom(html: string) {
    // without its own console it logs every style it does not know
    return new JSDOM(html, { virtualConsole: new VirtualConsole() });
  }

  private slots(document: Document) {
    return Array.from(document.querySelectorAll('[data-text]'));
  }

  // The texts of a design by name, a word in another style is *marked*
  private textsOf(document: Document) {
    return this.slots(document).map((slot) => {
      const copy = slot.cloneNode(true) as Element;
      // only there to make a long text fit
      copy
        .querySelectorAll('[data-fit]')
        .forEach((p) => p.replaceWith(...Array.from(p.childNodes)));
      copy.querySelectorAll('br').forEach((p) => p.replaceWith('\n'));
      Array.from(copy.children).forEach((p) => {
        const word = p.textContent?.trim();
        p.replaceWith(word && !/^\W+$/.test(word) ? `*${word}*` : word || '');
      });
      return {
        name: slot.getAttribute('data-text')!,
        text: (copy.textContent || '')
          .split('\n')
          .map((line) => line.replace(/\s+/g, ' ').trim())
          .filter((line) => line)
          .join('\n'),
      };
    });
  }

  // Every text gets a name that only it has. The AI names them, what it forgot
  // is found by its text
  private nameTexts(html: string, wanted: DesignTextDto[] = []) {
    const dom = this.dom(html);
    const { document } = dom.window;
    const plain = (text?: string | null) =>
      (text || '').replace(/[\s*]+/g, '').toLowerCase();
    const texts = Array.from(document.body.querySelectorAll('*')).filter(
      (p) =>
        !p.closest('svg, style, script') &&
        Array.from(p.childNodes).some(
          (node) => node.nodeType === 3 && node.textContent?.trim()
        )
    );
    for (const { name, text } of wanted) {
      if (
        plain(text) &&
        !this.slots(document).some((p) => p.getAttribute('data-text') === name)
      ) {
        texts
          .find((p) => plain(p.textContent) === plain(text))
          ?.setAttribute('data-text', name);
      }
    }
    for (const element of texts) {
      if (!element.closest('[data-text]')) {
        element.setAttribute('data-text', 'text');
      }
    }
    // one in another one, and one without a text, can not be written into
    for (const slot of this.slots(document)) {
      if (
        !slot.textContent?.trim() ||
        slot.querySelector('[data-text], img, svg, div, p, ul, li')
      ) {
        slot.removeAttribute('data-text');
      }
    }
    const used: string[] = [];
    for (const slot of this.slots(document)) {
      const name = slot.getAttribute('data-text')?.trim() || 'text';
      let free = name;
      for (let i = 2; used.includes(free); i++) {
        free = `${name} ${i}`;
      }
      used.push(free);
      slot.setAttribute('data-text', free);
    }
    return dom.serialize();
  }

  // The design with other texts. A text that is longer than the one before is
  // written smaller, an empty one goes away
  private writeTexts(html: string, texts: DesignTextDto[]) {
    const dom = this.dom(html);
    const { document } = dom.window;
    const before = this.textsOf(document);
    const slots = this.slots(document);
    const missing = texts.find(
      ({ name, text }) =>
        text.trim() && !slots.some((p) => p.getAttribute('data-text') === name)
    );
    if (missing) {
      throw new BadRequestException(
        `This design has no place for "${missing.text}" (${missing.name}). Leave that text empty, or make a new design`
      );
    }
    slots.forEach((slot, index) => {
      const entered = texts.find(
        ({ name }) => name === slot.getAttribute('data-text')
      );
      const old = before[index].text.replace(/\*/g, '');
      if (!entered || entered.text === before[index].text) {
        return;
      }
      const text = entered.text.replace(/\*/g, '');
      if (!text) {
        slot.remove();
        return;
      }
      const longest = (value: string) =>
        Math.max(...value.split(/\s+/).map((word) => word.length));
      // the lengths the design was made for stay the measure
      const fitted = slot.querySelector('[data-fit]');
      const [length, word] = fitted
        ?.getAttribute('data-fit')
        ?.split(' ')
        .map(Number) || [old.length, longest(old)];
      fitted?.replaceWith(...Array.from(fitted.childNodes));
      const size = Math.max(
        0.5,
        Math.min(
          1,
          Math.sqrt((length * 1.15) / text.length),
          (word * 1.3) / longest(text)
        )
      );
      // the style of the marked word
      const mark = Array.from(slot.children).find((p) => p.tagName !== 'BR');
      const [open, close] = mark
        ? (mark.cloneNode(false) as Element).outerHTML.split(/(?=<\/)/)
        : ['', ''];
      const content = escape(entered.text)
        .replace(/\*([^*\n]+)\*/g, (all, word) => `${open}${word}${close}`)
        .replace(/\*/g, '')
        .replace(/\n/g, '<br>');
      slot.innerHTML =
        size < 1
          ? `<span data-fit="${length} ${word}" style="display:inline-block;font-size:${size.toFixed(
              2
            )}em">${content}</span>`
          : content;
    });
    return dom.serialize();
  }

  // The layouts of a client, and the ones that belong to nobody
  async getLayouts(viewer: CreativeViewer, customerId?: string) {
    if (customerId && !canAccessCustomer(viewer, customerId)) {
      throw new NotFoundException('Client not found');
    }
    const layouts = await this._designsRepository.getLayouts(viewer.orgId, [
      null,
      ...(customerId ? [customerId] : []),
    ]);
    return layouts.map(({ createdById, layoutName, ...layout }) => ({
      ...layout,
      name: layoutName,
      canDelete: !viewer.creativeOnly || createdById === viewer.userId,
    }));
  }

  // A copy with files of its own: the design and the photos in it can be
  // deleted afterwards
  async saveLayout(viewer: CreativeViewer, id: string, name: string) {
    const design = await this.load(viewer, id);
    if (!design.path || !design.html) {
      throw new BadRequestException(
        design.path
          ? 'An AI picture has no texts to change, only a design can be a layout'
          : 'The design is not ready yet'
      );
    }
    const copy = async (path: string) => this.store(await this.read(path));
    const layout = await this._designsRepository.createDesign({
      organizationId: viewer.orgId,
      customerId: design.customerId,
      createdById: viewer.userId || null,
      prompt: design.prompt,
      method: design.method,
      width: design.width,
      height: design.height,
      html: this.nameTexts(design.html),
      images: (await Promise.all(
        (design.images as unknown as DesignImage[])
          // the logo is always the one the client has now
          .filter((p) => !LOGOS.includes(p.name))
          .map(async (p) => ({ name: p.name, path: await copy(p.path) }))
      )) as any,
      path: await copy(design.path),
      layoutName: name,
    });
    return this.view(layout);
  }

  // From then on it is an old design, which is cleaned up with the others
  async deleteLayout(viewer: CreativeViewer, id: string) {
    const layout = await this.load(viewer, id);
    if (viewer.creativeOnly && layout.createdById !== viewer.userId) {
      throw new ForbiddenException(
        'Only a social media manager can delete the layouts of others'
      );
    }
    await this._designsRepository.updateDesign(id, { layoutName: null });
    return { id };
  }

  // Captions for the channels and the texts of the graphics, with one request
  async writeContent(viewer: CreativeViewer, body: WriteContentDto) {
    const layout =
      body.layoutId && body.type !== 'text'
        ? await this.getDesign(viewer, body.layoutId)
        : undefined;
    const count =
      body.type === 'text' ? 0 : body.type === 'single' ? 1 : body.slides || 5;
    // contact details stay as they are, and the app counts the slides itself
    const fixed = (layout?.texts || []).filter((p) => /^contact/.test(p.name));
    const fields = layout
      ? layout.texts
          .filter((p) => p.name !== 'number' && !fixed.includes(p))
          .map((p) => ({
            name: p.name,
            about: `up to ${Math.ceil(
              Math.max(p.text.length * 1.2, 8)
            )} characters, now "${p.text.replace(/\n/g, ' ')}"`,
          }))
      : GRAPHIC_TEXTS;
    const channels = (await this.briefChannels(viewer, body.channels)).map(
      (p) => ({ id: p.id, max: p.max })
    );
    const [long, short] = partition(channels, (p) => p.max >= SHORT_CAPTION);
    const most = (list: typeof channels) =>
      Math.min(3000, ...list.map((p) => p.max));

    const answer = await this._openAi.writeContent(
      [
        await this.getBrief(viewer, body.channels, body.customerId),
        `Topic: ${body.topic}`,
        long.length || !short.length
          ? `caption: up to ${most(long)} characters.`
          : 'caption: leave it empty.',
        short.length
          ? `shortCaption: up to ${most(short)} characters.`
          : 'shortCaption: leave it empty.',
        count
          ? `slides: ${count}${
              body.type === 'carousel' ? ', a carousel' : ''
            }. The fields of each:\n${fields
              .map((p) => `- ${p.name}: ${p.about}`)
              .join('\n')}`
          : 'slides: none.',
      ].join('\n\n')
    );

    return {
      captions: [
        { list: long, text: answer.caption },
        { list: short, text: answer.shortCaption },
      ]
        .filter((p) => p.list.length || (!channels.length && p.list === long))
        .map((p) => ({
          channels: p.list.map(({ id }) => id),
          max: most(p.list),
          text: p.text.trim(),
        })),
      slides: Array.from({ length: count }, (_, index) => [
        ...fields.map(({ name }) => ({
          name,
          text:
            answer.slides[index]?.texts
              .find((p) => p.name === name)
              ?.text.trim() || '',
        })),
        ...fixed,
      ]),
    };
  }

  // the chosen channels with the length of their posts
  private async briefChannels(viewer: CreativeViewer, ids: string[]) {
    return (
      ids.length
        ? await this._designsRepository.getChannels(viewer.orgId, ids)
        : []
    )
      .map(({ customer, ...channel }) => ({
        ...channel,
        customer: customer?.deletedAt ? null : customer,
        max:
          socialIntegrationList
            .find((p) => p.identifier === channel.providerIdentifier)
            ?.maxLength(JSON.parse(channel.additionalSettings || '[]')) || 3000,
      }))
      .filter((p) => canAccessCustomer(viewer, p.customer?.id || null));
  }

  // All that the assistant has to know: the business and the brand of the
  // client, and the channels it writes for. It comes with every message, so it
  // is short, and never different for the same channels.
  async getBrief(
    viewer: CreativeViewer,
    channelIds: string[],
    customerId?: string
  ) {
    const channels = await this.briefChannels(viewer, channelIds);
    // the client of the channels is known already
    const chosen =
      customerId && !channels.some((p) => p.customer?.id === customerId)
        ? await this.clientBrand(viewer, customerId)
        : undefined;
    const clients = uniqBy(
      [
        ...(chosen ? [{ id: customerId!, ...chosen }] : []),
        ...channels.flatMap((p) => p.customer || []),
      ],
      'id'
    );
    const layouts = clients.length
      ? await this._designsRepository.getLayouts(
          viewer.orgId,
          clients.map((p) => p.id)
        )
      : [];
    const line = (label: string, value?: string | null) =>
      value?.trim()
        ? [`${label}: ${value.trim().slice(0, MAX_BRIEF_TEXT)}`]
        : [];
    const channelLines = (customerId?: string) =>
      channels
        .filter((p) => p.customer?.id === customerId)
        .map(
          (p) =>
            `- ${p.customName || p.name} (${p.providerIdentifier}, id ${
              p.id
            }): up to ${p.max} characters`
        );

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
        ...line(
          'Layouts (id, name)',
          layouts
            .filter((layout) => layout.customerId === p.id)
            .slice(0, MAX_BRIEF_LAYOUTS)
            .map((layout) => `${layout.id} ${layout.layoutName}`)
            .join(', ')
        ),
        ...(channelLines(p.id).length
          ? ['Channels:', ...channelLines(p.id)]
          : []),
      ]),
      ...(channelLines().length
        ? ['Channels without a client:', ...channelLines()]
        : []),
      ...(clients.length > MAX_BRIEF_CLIENTS
        ? ['These are many clients: ask which one it is for.']
        : []),
    ].join('\n');
  }

  // Making one takes up to a few minutes, longer than a request can stay open:
  // it goes on after the answer and the caller asks how it is going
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
    if (previous && body.texts && !body.prompt) {
      return this.fillDesign(viewer, previous, body);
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
      ...this.logoIds(brand),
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
      (p) => !LOGOS.includes(p.name)
    );
    const photos = kept.filter((p) => p.name.startsWith('photo')).length;
    const { width, height } = previous || DESIGN_SIZES[body.size || 'square'];
    const design = await this._designsRepository.createDesign({
      organizationId: viewer.orgId,
      customerId,
      createdById: viewer.userId || null,
      prompt: [
        body.prompt,
        ...(body.texts?.some((p) => p.text)
          ? [
              `Exactly these texts, each with its name as data-text:\n${body.texts
                .filter((p) => p.text)
                .map((p) => `${p.name}: ${p.text}`)
                .join('\n')}`,
            ]
          : []),
      ].join('\n\n'),
      method,
      width,
      height,
      images: [
        ...this.logosOf(brand, files),
        ...kept,
        ...photoIds.map((id, index) => ({
          name: `photo${photos + index + 1}`,
          path: pathOf(id)!,
        })),
      ] as any,
    });

    this.finish(design, this.make(org, design, brand, previous, body.texts));
    this.deleteOldDesigns().catch((err) => {
      console.error('Could not clean up old designs:', err);
    });

    return this.view(design);
  }

  // what went wrong is shown with the design
  private finish(design: DesignRow, making: Promise<unknown>) {
    making.catch(async (err) => {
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
  }

  // The same design or layout with other texts and photos. Nothing of it goes
  // to the AI
  private async fillDesign(
    viewer: CreativeViewer,
    previous: DesignRow,
    { texts, mediaIds }: CreateDesignDto
  ) {
    if (!previous.html) {
      throw new BadRequestException(
        'An AI picture has no texts to change, only a design has them'
      );
    }
    if (!this.browser()) {
      throw new BadRequestException(NO_BROWSER);
    }
    if (
      (await this._designsRepository.countWorking(
        viewer.orgId,
        dayjs().subtract(WORKING_MINUTES, 'minute').toDate(),
        true
      )) >= MAX_FILLING
    ) {
      throw new BadRequestException(
        'Many designs are being made right now, wait a moment'
      );
    }
    const html = this.writeTexts(this.nameTexts(previous.html, texts), texts!);
    const brand = previous.customerId
      ? await this._designsRepository.getBrand(
          viewer.orgId,
          previous.customerId
        )
      : null;
    const photoIds = uniq(mediaIds || []);
    const files = await this._designsRepository.getImages(viewer.orgId, [
      ...photoIds,
      ...this.logoIds(brand),
    ]);
    const pathOf = (id?: string | null) => files.find((p) => p.id === id)?.path;
    if (photoIds.some((id) => !pathOf(id))) {
      throw new BadRequestException('Media not found');
    }
    this.onlyImages(files);
    const [logos, photos] = partition(
      previous.images as unknown as DesignImage[],
      (p) => LOGOS.includes(p.name)
    );
    const brandLogos = this.logosOf(brand, files);
    const design = await this._designsRepository.createDesign({
      organizationId: viewer.orgId,
      customerId: previous.customerId,
      createdById: viewer.userId || null,
      prompt:
        texts!
          .map((p) => p.text.replace(/\*/g, ''))
          .filter((p) => p)
          .join('\n') || previous.prompt,
      method: previous.method,
      width: previous.width,
      height: previous.height,
      html,
      images: [
        ...(brandLogos.length ? brandLogos : logos),
        // new photos take the places of the ones in it
        ...photos.map((p, index) =>
          photoIds[index] ? { name: p.name, path: pathOf(photoIds[index])! } : p
        ),
      ] as any,
    });
    this.finish(
      design,
      (async () => {
        const used = await Promise.all(
          (design.images as unknown as DesignImage[]).map(async (p) => ({
            ...p,
            data: await this.read(p.path),
          }))
        );
        const drawn = await this.draw(html, used, design);
        await this._designsRepository.updateDesign(design.id, {
          html: drawn.html,
          path: await this.store(drawn.image),
        });
      })()
    );
    this.deleteOldDesigns().catch((err) => {
      console.error('Could not clean up old designs:', err);
    });
    return this.view(design);
  }

  private async make(
    org: Organization,
    design: DesignRow,
    brand: Awaited<ReturnType<CreativeDesignsRepository['getBrand']>>,
    previous?: DesignRow,
    texts?: DesignTextDto[]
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
      ...(images.some((p) => p.name === 'logodark')
        ? [
            'asset:logodark is the same logo for dark backgrounds. Only write asset:logo: the one of the two that is readable there is put in its place. So put it directly on any background, without a box behind it.',
          ]
        : []),
      ...(previous?.html
        ? [
            `This is the page you made before, the last attached image shows how it looks:\n${previous.html.replace(
              ANY_LOGO,
              'asset:logo'
            )}`,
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
      return {
        html: this.nameTexts(html, texts),
        photo: withPhoto ? photo : undefined,
      };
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
        return { used, ...(await this.draw(html, used, design)) };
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

  private logoIds(
    brand: Awaited<ReturnType<CreativeDesignsRepository['getBrand']>>
  ) {
    return [brand?.logoId, brand?.logoDarkId].filter((p): p is string => !!p);
  }

  // with only one of them, that is the logo for everything
  private logosOf(
    brand: Awaited<ReturnType<CreativeDesignsRepository['getBrand']>>,
    files: { id: string; path: string }[]
  ): DesignImage[] {
    return this.logoIds(brand)
      .flatMap((id) => files.find((p) => p.id === id) || [])
      .map(({ path }, index) => ({ name: LOGOS[index], path }));
  }

  // The picture of a page. With two logos it is drawn with both and without
  // one: that shows where the logo is and what is behind it
  private async draw(
    page: string,
    files: { name: string; data: Buffer }[],
    design: DesignRow
  ) {
    const { width, height } = design;
    const html = page.replace(ANY_LOGO, 'asset:logo');
    const logos = LOGOS.flatMap(
      (name) => files.find((p) => p.name === name) || []
    );
    const shoot = async (name: string) => {
      const used = html.replace(ANY_LOGO, `asset:${name}`);
      return {
        html: used,
        image: await this.render(
          await this.compose(used, files, design),
          width,
          height
        ),
      };
    };
    if (logos.length < 2 || html === html.replace(ANY_LOGO, '')) {
      return shoot('logo');
    }

    const drawn = [await shoot('logo'), await shoot('logodark')];
    const [light, dark, empty] = await Promise.all(
      [...drawn, await shoot('logonone')].map((p) =>
        sharp(p.image).flatten().toColourspace('srgb').raw().toBuffer()
      )
    );
    const sum = [0, 0, 0];
    let count = 0;
    for (let i = 0; i < empty.length; i += 3) {
      const changed = [light, dark].some(
        (p) =>
          Math.abs(p[i] - empty[i]) +
            Math.abs(p[i + 1] - empty[i + 1]) +
            Math.abs(p[i + 2] - empty[i + 2]) >
          30
      );
      if (changed) {
        count++;
        sum.forEach((_, c) => (sum[c] += empty[i + c]));
      }
    }
    // the logo is not visible at all, or the page has no place for it
    if (!count) {
      return drawn[0];
    }
    const behind = sum.map((p) => p / count);
    const [first, second] = await Promise.all(
      logos.map((p) => this.readable(p.data, behind))
    );
    return drawn[second > first ? 1 : 0];
  }

  // How well a logo can be read on a colour, 1 to FULL_CONTRAST
  private async readable(logo: Buffer, behind: number[]) {
    const { data, info } = await sharp(logo)
      .rotate()
      .resize(200, 200, { fit: 'inside' })
      .toColourspace('srgb')
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const light = (color: ArrayLike<number>) =>
      [0.2126, 0.7152, 0.0722].reduce((all, part, c) => {
        const value = color[c] / 255;
        return (
          all +
          part *
            (value <= 0.04045
              ? value / 12.92
              : ((value + 0.055) / 1.055) ** 2.4)
        );
      }, 0.05);
    const far = (a: ArrayLike<number>, b: ArrayLike<number>) =>
      Math.max(...[0, 1, 2].map((c) => Math.abs(a[c] - b[c]))) > 40;

    // a file without transparency brings a box of its own colour
    const corners = [
      0,
      info.width - 1,
      info.width * (info.height - 1),
      info.width * info.height - 1,
    ].map((p) => data.subarray(p * 4, p * 4 + 4));
    const box = corners.every((p) => p[3] > 250 && !far(p, corners[0]))
      ? corners[0]
      : undefined;
    const back = light(box || behind);
    let total = 0;
    let weight = 0;
    for (let i = 0; i < data.length; i += 4) {
      const color = data.subarray(i, i + 3);
      if (box && !far(color, box)) {
        continue;
      }
      const own = light(color);
      total +=
        data[i + 3] *
        Math.min(Math.max(own, back) / Math.min(own, back), FULL_CONTRAST);
      weight += data[i + 3];
    }
    const contrast = weight ? total / weight : 1;
    // readable, but a box on another colour looks worse than none
    return box && far(box, behind) ? contrast / 2 : contrast;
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
    if (files.some((p) => p.name === 'logodark')) {
      await this.sameSize(urls);
    }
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

  // The second logo, and none, in a frame with the size of the first: nothing on
  // the page moves when one takes the place of the other
  private async sameSize(urls: Map<string, string>) {
    const [logo, dark] = LOGOS.map((name) => urls.get(name));
    if (!logo) {
      return;
    }
    const { width, height } = await sharp(
      Buffer.from(logo.split(',')[1], 'base64')
    ).metadata();
    const frame = (content: string) =>
      `data:image/svg+xml;base64,${Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${content}</svg>`
      ).toString('base64')}`;
    urls.set('logonone', frame(''));
    if (dark) {
      urls.set(
        'logodark',
        frame(`<image width="100%" height="100%" href="${dark}"/>`)
      );
    }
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
        return {
          designId: id,
          status: 'ready',
          ...media,
          ...(design.texts.length ? { texts: design.texts } : {}),
        };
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
    const ids = this.logoIds(brand);
    const logos = ids.length
      ? await this._designsRepository.getImages(viewer.orgId, ids)
      : [];
    return {
      logo: logos.find((p) => p.id === brand.logoId) || null,
      logoDark: logos.find((p) => p.id === brand.logoDarkId) || null,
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
    const logoIds = uniq([body.logoId, body.logoDarkId]).filter(
      (p): p is string => !!p
    );
    if (logoIds.length) {
      const logos = await this._designsRepository.getImages(
        viewer.orgId,
        logoIds
      );
      if (logos.length !== logoIds.length) {
        throw new BadRequestException('Media not found');
      }
      this.onlyImages(logos);
    }
    const fonts = [...Object.keys(FONTS), ...brand.fonts.map((p) => p.family)];
    for (const font of [body.headingFont, body.textFont]) {
      if (font && !fonts.includes(font)) {
        throw new BadRequestException(`The font ${font} is not available`);
      }
    }
    await this._designsRepository.updateBrand(viewer.orgId, customerId, {
      logoId: body.logoId || null,
      ...(body.logoDarkId === undefined
        ? {}
        : { logoDarkId: body.logoDarkId || null }),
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
