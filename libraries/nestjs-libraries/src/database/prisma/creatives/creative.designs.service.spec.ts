import sharp from 'sharp';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const storage = vi.hoisted(() => ({
  removeFile: vi.fn(async () => {}),
  uploadSimple: vi.fn(async () => 'https://app/uploads/made.png'),
}));
vi.mock('@gitroom/nestjs-libraries/upload/upload.factory', () => ({
  UploadFactory: { createStorage: () => storage },
}));
const ai = vi.hoisted(() => ({
  text: { provider: 'anthropic' } as any,
  image: {} as any,
}));
vi.mock('@gitroom/nestjs-libraries/openai/ai.connection', () => ({
  getAiConnection: () => ai.text,
  getDesignConnection: () => ai.text,
  getImageConnection: () => ai.image,
}));

import { CreativeDesignsService } from '@gitroom/nestjs-libraries/database/prisma/creatives/creative.designs.service';

const manager = {
  orgId: 'org',
  userId: 'manager',
  creativeOnly: false,
  customerIds: [] as string[],
};
const designer = {
  orgId: 'org',
  userId: 'designer',
  creativeOnly: true,
  customerIds: ['client-a'],
};
const org = { id: 'org' } as any;

const design = (overrides: Record<string, any> = {}) => ({
  id: 'design',
  organizationId: 'org',
  customerId: null,
  createdById: 'manager',
  prompt: 'Summer sale',
  method: 'design',
  width: 1080,
  height: 1080,
  html: null,
  images: [],
  path: null,
  mediaId: null,
  error: null,
  layoutName: null,
  createdAt: new Date(),
  ...overrides,
});
const brand = (overrides: Record<string, any> = {}) => ({
  name: 'Client A',
  website: null,
  about: null,
  brandNotes: null,
  logoId: null,
  brandColors: ['#101ec5'],
  headingFont: null,
  textFont: null,
  fonts: [],
  ...overrides,
});
const font = readFileSync(resolve('var/fonts/Anton-Regular.ttf'));

describe('CreativeDesignsService', () => {
  let repository: Record<string, any>;
  let openAi: Record<string, any>;
  let service: any;
  let media: Record<string, any>;

  beforeEach(() => {
    vi.clearAllMocks();
    ai.text = { provider: 'anthropic' };
    ai.image = {};
    repository = {
      createDesign: vi.fn(async (data: any) => design(data)),
      getDesign: vi.fn(async () => design()),
      updateDesign: vi.fn(async (_: string, data: any) => design(data)),
      countWorking: vi.fn(async () => 0),
      getOldDesigns: vi.fn(async () => []),
      deleteDesigns: vi.fn(),
      getKeptImages: vi.fn(async () => []),
      setMedia: vi.fn(async () => true),
      getBrand: vi.fn(async () => brand()),
      updateBrand: vi.fn(),
      getImages: vi.fn(async () => []),
      getFontFiles: vi.fn(async () => []),
      countFonts: vi.fn(async () => 0),
      addFont: vi.fn(async (data: any) => data),
      deleteFont: vi.fn(),
      getLayouts: vi.fn(async () => []),
      getChannels: vi.fn(async () => []),
    };
    openAi = {
      writeDesign: vi.fn(async () => ({
        html: '<html><head></head><body><h1>Sale</h1></body></html>',
      })),
    };
    media = { generateImage: vi.fn(), saveFile: vi.fn(), deleteMedia: vi.fn() };
    service = new CreativeDesignsService(
      repository as any,
      media as any,
      { useCredit: (_: any, __: any, run: any) => run() } as any,
      openAi as any
    );
    service.browser = () => '/usr/bin/chromium';
    service.print = vi.fn(async () => Buffer.from('png'));
  });

  it('puts what the AI wrote in a frame without scripts or requests', () => {
    const page = service.page(
      '<html><head></head><body class="a"><script>alert(1)</script>&amp;"></iframe><script>x</script></body></html>',
      1080,
      1350,
      []
    );
    expect(page).toContain(`default-src 'none'`);
    expect(page).toContain('<iframe sandbox="" srcdoc="');
    // nothing of it can end the attribute, so it stays inside of the frame
    const [, inside] = page.split('srcdoc="');
    expect(inside.slice(inside.indexOf('"'))).toBe('"></iframe></body></html>');
  });

  it('gives the AI the brand of the client and saves the image', async () => {
    repository.getBrand.mockResolvedValue(
      brand({ headingFont: 'Lora', textFont: 'Mukta' })
    );
    await service.createDesign(manager, org, {
      prompt: 'Summer sale',
      size: 'portrait',
      method: 'design',
      customerId: 'client-a',
    });
    await vi.waitFor(() =>
      expect(repository.updateDesign).toHaveBeenCalledWith(
        'design',
        expect.objectContaining({ path: 'https://app/uploads/made.png' })
      )
    );
    const [brief] = openAi.writeDesign.mock.calls[0];
    expect(brief).toContain('1080x1350');
    expect(brief).toContain('#101ec5');
    expect(brief).toContain('Font of the headings: Lora');
    expect(brief).toContain('You can not ask for a photo');
  });

  it('makes the design without a photo when the image service fails', async () => {
    openAi.writeDesign.mockResolvedValueOnce({ html: 'a', photo: 'A roof' });
    media.generateImage.mockRejectedValue(new Error('no credit'));
    await service.createDesign(manager, org, { prompt: 'Sale' });
    await vi.waitFor(() =>
      expect(repository.updateDesign).toHaveBeenCalledWith(
        'design',
        expect.objectContaining({ images: [], path: expect.any(String) })
      )
    );
    expect(openAi.writeDesign.mock.calls[1][0]).toContain('can not ask');
  });

  it('refuses videos and a change to a design that is not ready', async () => {
    repository.getImages.mockResolvedValue([
      { id: 'video', path: 'https://app/uploads/a.mp4' },
    ]);
    await expect(
      service.createDesign(manager, org, { prompt: 'x', mediaIds: ['video'] })
    ).rejects.toThrow('Only images');
    await expect(
      service.updateBrand(manager, 'client-a', { logoId: 'video', colors: [] })
    ).rejects.toThrow('Only images');
    await expect(
      service.createDesign(manager, org, { prompt: 'x', designId: 'design' })
    ).rejects.toThrow('not ready');
  });

  it('gives a design as a PDF, with its own images inside', async () => {
    await expect(service.getPdf(manager, 'design')).rejects.toThrow(
      'not ready'
    );
    repository.getDesign.mockResolvedValue(
      design({
        path: 'https://app/a.png',
        html: '<body><img src="asset:logo"></body>',
        images: [{ name: 'logo', path: 'logo.png' }],
      })
    );
    service.read = vi.fn(async () => Buffer.from('logo'));
    service.dataUrl = vi.fn(async () => 'data:image/png;base64,bG9nbw==');
    expect((await service.getPdf(manager, 'design')).title).toBe('Summer sale');
    const [page, , , pdf] = service.print.mock.calls[0];
    expect(page).toContain('bG9nbw==');
    expect(pdf).toBe(true);
  });

  it('draws the logo that can be read on what is behind it', async () => {
    const flat = (background: string, alpha = 1) =>
      sharp({
        create: { width: 40, height: 20, channels: 4, background },
      })
        .ensureAlpha(alpha)
        .png()
        .toBuffer();
    // no box around it: the corners are transparent
    const logo = async (color: string) =>
      sharp(await flat('#00000000'))
        .composite([
          {
            input: Buffer.from(
              `<svg width="40" height="20"><circle cx="20" cy="10" r="8" fill="${color}"/></svg>`
            ),
          },
        ])
        .png()
        .toBuffer();
    const files = [
      { name: 'logo', data: await logo('#0b1b4d') },
      { name: 'logodark', data: await logo('#ffffff') },
    ];
    let back = '';
    service.render = vi.fn(async (page: string) =>
      sharp(await flat(back))
        .composite([
          { input: Buffer.from(page.match(/base64,([^"]+)/)![1], 'base64') },
        ])
        .png()
        .toBuffer()
    );
    service.page = (html: string) => html;
    const used = async (color: string, html = '<img src="asset:logo">') => {
      back = color;
      return (await service.draw(html, files, { width: 40, height: 20 })).html;
    };
    expect(await used('#ffffff')).toContain('asset:logo"');
    expect(await used('#0b1b4d')).toContain('asset:logodark"');
    // a layout made on dark, with other colours now
    expect(await used('#fafafa', '<img src="asset:logodark">')).toContain(
      'asset:logo"'
    );
    expect(service.render).toHaveBeenCalledTimes(9);

    // a file with a white box is fine on white, on navy the other one is better
    const boxed = await sharp(await logo('#0b1b4d'))
      .flatten({ background: '#ffffff' })
      .png()
      .toBuffer();
    files[0] = { name: 'logo', data: boxed };
    expect(await used('#ffffff')).toContain('asset:logo"');
    expect(await used('#0b1b4d')).toContain('asset:logodark"');
  });

  it('keeps a photo that a newer design still has', async () => {
    const photo = (path: string) => [{ name: 'ai', path }];
    repository.getOldDesigns.mockResolvedValue([
      design({ images: photo('used.png') }),
      design({ images: photo('unused.png'), path: 'old.png' }),
    ]);
    repository.getKeptImages.mockResolvedValue([{ images: photo('used.png') }]);
    await service.deleteOldDesigns();
    expect(storage.removeFile.mock.calls).toEqual([
      ['old.png'],
      ['unused.png'],
    ]);
  });

  it('saves a design once when two ask for it', async () => {
    repository.getDesign
      .mockResolvedValueOnce(design({ path: 'https://app/a.png' }))
      .mockResolvedValue(design({ path: 'https://app/a.png', mediaId: 'one' }));
    repository.getImages.mockResolvedValue([{ id: 'one', path: 'a.png' }]);
    repository.setMedia.mockResolvedValue(false);
    media.saveFile.mockResolvedValue({ id: 'two', path: 'a.png' });
    expect((await service.saveDesign(manager, 'design')).id).toBe('one');
    expect(media.deleteMedia).toHaveBeenCalledWith('org', 'two');
  });

  it('saves why a design failed', async () => {
    openAi.writeDesign.mockRejectedValue(new Error('boom'));
    await service.createDesign(manager, org, { prompt: 'Sale' });
    await vi.waitFor(() =>
      expect(repository.updateDesign).toHaveBeenCalledWith('design', {
        error: expect.stringContaining('try again'),
      })
    );
  });

  it('refuses a way that is not set up, too many at once and other clients', async () => {
    await expect(
      service.createDesign(designer, org, {
        prompt: 'Sale',
        customerId: 'client-b',
      })
    ).rejects.toThrow('Client not found');
    repository.countWorking.mockResolvedValue(3);
    await expect(
      service.createDesign(manager, org, { prompt: 'Sale' })
    ).rejects.toThrow('being made');
    ai.image = undefined;
    await expect(
      service.createDesign(manager, org, { prompt: 'Sale', method: 'picture' })
    ).rejects.toThrow('not set up');
    expect(repository.createDesign).not.toHaveBeenCalled();
  });

  it('hides the designs of others from a designer', async () => {
    await expect(service.getDesign(designer, 'design')).rejects.toThrow(
      'not found'
    );
    expect((await service.getDesign(manager, 'design')).status).toBe('working');
  });

  it('reads the family and the weight of a font from its name', async () => {
    const add = (originalname: string) =>
      service.addFont(manager, 'client-a', { originalname, buffer: font });
    expect(await add('Gilroy-ExtraBoldItalic.ttf')).toMatchObject({
      family: 'Gilroy',
      weight: '800',
      italic: true,
    });
    expect(await add('Acme_Sans-Regular.ttf')).toMatchObject({
      family: 'Acme Sans',
      weight: '400',
      italic: false,
    });
    expect(await add('Figtree[wght].ttf')).toMatchObject({
      family: 'Figtree',
      weight: '100 900',
    });
    expect(await add('Boldonse-Regular.ttf')).toMatchObject({
      family: 'Boldonse',
      weight: '400',
    });
  });

  it('only takes font files, and only of managers', async () => {
    const file = { originalname: 'a.ttf', buffer: Buffer.from('<svg/>') };
    await expect(service.addFont(manager, 'client-a', file)).rejects.toThrow(
      'not a font'
    );
    await expect(service.addFont(designer, 'client-a', file)).rejects.toThrow(
      'manager'
    );
    await expect(
      service.updateBrand(designer, 'client-a', { colors: [] })
    ).rejects.toThrow('manager');
  });

  describe('Texts of a design', () => {
    const page =
      '<html><head><style>h1{color:red}</style></head><body><h1 data-text="headline">Free <em class="x">solar</em><br>check</h1><p>Call us</p><div data-text="text"><span>Nested</span><p data-text="text">Deep</p></div><b data-text="button">Book</b></body></html>';
    const ready = (overrides: Record<string, any> = {}) =>
      design({ html: page, path: 'https://app/uploads/a.png', ...overrides });

    it('names every text once, also what the AI forgot', () => {
      const html = service.nameTexts(page, [
        { name: 'contact', text: 'Call us' },
      ]);
      expect(service.textsOf(service.dom(html).window.document)).toEqual([
        { name: 'headline', text: 'Free *solar*\ncheck' },
        { name: 'contact', text: 'Call us' },
        { name: 'text', text: 'Deep' },
        { name: 'button', text: 'Book' },
      ]);
      expect(html).toContain('h1{color:red}');
    });

    it('writes new ones without the AI, safely and smaller when longer', async () => {
      repository.getDesign.mockResolvedValue(ready());
      await service.createDesign(manager, org, {
        designId: 'design',
        texts: [
          { name: 'headline', text: 'Save *now*' },
          { name: 'button', text: '' },
          { name: 'text', text: '<script>alert(1)</script> & much more' },
        ],
      });
      const { html, prompt } = repository.createDesign.mock.calls[0][0];
      expect(html).toContain('Save <em class="x">now</em>');
      expect(html).not.toContain('Book');
      expect(html).not.toContain('<script>');
      expect(html).toMatch(/font-size:0\.\d+em/);
      expect(prompt).toContain('Save now');
      await vi.waitFor(() =>
        expect(repository.updateDesign).toHaveBeenCalledWith('design', {
          html,
          path: 'https://app/uploads/made.png',
        })
      );
      expect(openAi.writeDesign).not.toHaveBeenCalled();
    });

    it('keeps the marked word and the size when a text changes again', () => {
      const long = service.writeTexts(page, [
        {
          name: 'headline',
          text: 'A much longer headline with one *marked* word in it',
        },
      ]);
      expect(service.textsOf(service.dom(long).window.document)[0].text).toBe(
        'A much longer headline with one *marked* word in it'
      );
      const short = service.writeTexts(long, [
        { name: 'headline', text: 'Free *sun*' },
      ]);
      expect(short).toContain(
        '<h1 data-text="headline">Free <em class="x">sun</em></h1>'
      );
      expect(
        service.writeTexts(short, [
          {
            name: 'headline',
            text: 'A much longer headline with one *marked* word in it',
          },
        ])
      ).toMatch(/data-fit[^>]*>A much longer.*<em class="x">marked<\/em>/);
    });

    it('says which text has no place instead of leaving it out', () => {
      expect(() =>
        service.writeTexts(page, [
          { name: 'headline', text: 'Two' },
          { name: 'label', text: 'The point' },
        ])
      ).toThrow('no place for "The point"');
    });

    it('lets everyone who works for the client use its layouts, nobody else', async () => {
      repository.getDesign.mockResolvedValue(
        ready({ layoutName: 'Offer', customerId: 'client-a' })
      );
      expect((await service.getDesign(designer, 'design')).layoutName).toBe(
        'Offer'
      );
      await expect(service.deleteLayout(designer, 'design')).rejects.toThrow(
        'Only a social media manager'
      );
      repository.getDesign.mockResolvedValue(
        ready({ layoutName: 'Offer', customerId: 'client-b' })
      );
      await expect(service.getDesign(designer, 'design')).rejects.toThrow(
        'Design not found'
      );
    });
  });

  it('writes captions by length and the texts of every slide in one request', async () => {
    const channel = (id: string, providerIdentifier: string) => ({
      id,
      name: id,
      providerIdentifier,
      additionalSettings: '[]',
      customer: null,
    });
    repository.getChannels.mockResolvedValue([
      channel('li', 'linkedin'),
      channel('bs', 'bluesky'),
    ]);
    openAi.writeContent = vi.fn(async () => ({
      caption: 'Long',
      shortCaption: 'Short',
      slides: [{ texts: [{ name: 'headline', text: 'One' }] }],
    }));
    const { captions, slides } = await service.writeContent(manager, {
      topic: 'Solar',
      type: 'carousel',
      slides: 3,
      channels: ['li', 'bs'],
    });
    expect(captions).toEqual([
      { channels: ['li'], max: 3000, text: 'Long' },
      { channels: ['bs'], max: 300, text: 'Short' },
    ]);
    expect(slides).toHaveLength(3);
    expect(slides[0]).toEqual([
      { name: 'headline', text: 'One' },
      { name: 'text', text: '' },
    ]);
    expect(openAi.writeContent).toHaveBeenCalledTimes(1);
  });
});
