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
});
