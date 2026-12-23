import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpException } from '@nestjs/common';

const redis = vi.hoisted(() => new Map<string, string>());
vi.mock('@gitroom/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: {
    get: async (key: string) => redis.get(key) ?? null,
    set: async (key: string, value: string, ...options: unknown[]) => {
      if (options.includes('NX') && redis.has(key)) {
        return null;
      }
      redis.set(key, value);
      return 'OK';
    },
    del: async (key: string) => (redis.delete(key) ? 1 : 0),
  },
}));
vi.mock(
  '@gitroom/nestjs-libraries/database/prisma/media/media.service',
  () => ({
    MediaService: class {},
  })
);

import { CanvaService } from '@gitroom/nestjs-libraries/database/prisma/canva/canva.service';

const user = { id: 'me' } as any;
const HOUR = 60 * 60 * 1000;

// one connection, like the table of the database
const table = new Map<string, any>();
const repository = {
  getConnection: async (id: string) =>
    table.has(id) ? { name: table.get(id).name } : null,
  getTokens: async (id: string) =>
    table.has(id) ? { ...table.get(id) } : null,
  saveConnection: vi.fn(async (id: string, data: any) => {
    table.set(id, data);
  }),
  replaceTokens: async (id: string, used: string, data: any) => {
    if (table.get(id)?.refreshToken !== used) {
      return false;
    }
    table.set(id, { ...table.get(id), ...data });
    return true;
  },
  deleteConnection: async (id: string, used?: string) => {
    if (!used || table.get(id)?.refreshToken === used) {
      table.delete(id);
    }
  },
  deleteAllConnections: vi.fn(async () => table.clear()),
};
let app: { clientId: string; clientSecret: string } | undefined;
const settings = {
  getCanvaApp: async () => app,
  saveCanvaApp: vi.fn(async (value: any) => {
    app = value || undefined;
  }),
  canManageInstance: async () => true,
  encryptToken: async (value: string) => `encrypted:${value}`,
  decryptToken: async (value: string) => {
    if (!value.startsWith('encrypted:')) {
      throw new Error('Not readable');
    }
    return value.slice('encrypted:'.length);
  },
};
const media = {
  uploadFromUrl: vi.fn(),
  deleteMedia: vi.fn(),
};
const service = new CanvaService(
  repository as any,
  settings as any,
  media as any
);

// the answers of Canva by path, a function sees the request
let answers: Record<string, any>;
const requests: { path: string; options: any }[] = [];
const answer = (status: number, body: any) => ({ status, body });
const of = (path: string) => requests.filter((p) => p.path === path);

const connected = (expiresIn = HOUR) =>
  table.set('me', {
    accessToken: 'encrypted:access-1',
    refreshToken: 'encrypted:refresh-1',
    expiresAt: new Date(Date.now() + expiresIn),
    name: 'Jane',
  });
const failure = async (promise: Promise<unknown>) => {
  const err = await promise.then(
    () => null,
    (error) => error
  );
  expect(err).toBeInstanceOf(HttpException);
  // it would sign the user out
  expect(err.getStatus()).not.toBe(401);
  return { status: err.getStatus(), message: err.getResponse().message };
};

describe('Canva service', () => {
  beforeEach(() => {
    redis.clear();
    table.clear();
    requests.length = 0;
    app = { clientId: 'OC-1', clientSecret: 'app-secret' };
    media.uploadFromUrl
      .mockReset()
      .mockImplementation(async (org, url, adjust, originalName) => ({
        id: `media-${url.split('/').pop()}`,
        path: `/uploads/${url.split('/').pop()}`,
        originalName,
      }));
    media.deleteMedia.mockReset().mockResolvedValue(undefined);
    answers = {
      '/v1/designs': answer(200, { items: [] }),
      '/v1/designs/D1': answer(200, {
        design: { id: 'D1', title: 'Summer sale', page_count: 2, urls: {} },
      }),
      '/v1/users/me/profile': answer(200, {
        profile: { display_name: 'Jane' },
      }),
      '/v1/oauth/token': answer(200, {
        access_token: 'access-2',
        refresh_token: 'refresh-2',
        expires_in: 14400,
      }),
      '/v1/oauth/introspect': answer(200, { active: false }),
    };
    vi.stubGlobal('fetch', async (url: string, options: any) => {
      const path = new URL(url).pathname.replace(/^\/rest/, '');
      requests.push({ path, options });
      const found = answers[path];
      const { status, body } =
        typeof found === 'function'
          ? await found(options)
          : found || answer(404, { code: 'not_found' });
      return new Response(JSON.stringify(body), { status });
    });
  });

  describe('Signing in', () => {
    const start = async (userId = 'me') => {
      const { url } = await service.connect(userId);
      return new URL(url).searchParams;
    };

    it('stores the tokens encrypted and answers without them', async () => {
      const params = await start();
      expect(params.get('code_challenge_method')).toBe('S256');
      expect(params.get('redirect_uri')).toMatch(/\/canva\/callback$/);
      const result = await service.callback('me', {
        code: 'code',
        state: params.get('state')!,
      });
      expect(table.get('me')).toMatchObject({
        accessToken: 'encrypted:access-2',
        refreshToken: 'encrypted:refresh-2',
        name: 'Jane',
      });
      const shown = JSON.stringify([
        result,
        await service.getStatus(user),
        await service.getSettings(),
      ]);
      expect(shown).not.toMatch(/access-|refresh-|app-secret/);
      expect(shown).toContain('OC-1');
    });

    it('refuses the state of another user and a state that was used', async () => {
      const state = (await start()).get('state')!;
      expect(
        (await failure(service.callback('other', { code: 'code', state })))
          .message
      ).toContain('another account');
      expect(of('/v1/oauth/token')).toHaveLength(0);
      await service.callback('me', { code: 'code', state });
      await failure(service.callback('me', { code: 'code', state }));
      expect(of('/v1/oauth/token')).toHaveLength(1);
      expect(table.has('other')).toBe(false);
    });
  });

  describe('Refresh tokens', () => {
    it('uses one once for parallel requests and keeps the new pair', async () => {
      connected(-1000);
      answers['/v1/oauth/token'] = async () => {
        await new Promise((res) => setTimeout(res, 50));
        return answer(200, {
          access_token: 'access-2',
          refresh_token: 'refresh-2',
          expires_in: 14400,
        });
      };
      await Promise.all([1, 2, 3, 4].map(() => service.getDesigns('me', {})));
      expect(of('/v1/oauth/token')).toHaveLength(1);
      expect(of('/v1/oauth/token')[0].options.body.get('refresh_token')).toBe(
        'refresh-1'
      );
      expect(table.get('me').refreshToken).toBe('encrypted:refresh-2');
      for (const { options } of of('/v1/designs')) {
        expect(options.headers.Authorization).toBe('Bearer access-2');
      }
      expect(redis.size).toBe(0);
    });

    it('gets a new one when Canva refuses the access token', async () => {
      connected();
      answers['/v1/designs'] = ({ headers }: any) =>
        headers.Authorization === 'Bearer access-2'
          ? answer(200, { items: [] })
          : answer(401, { code: 'revoked_access_token' });
      expect((await service.getDesigns('me', {})).designs).toEqual([]);
    });

    it('asks to connect again when the grant is gone', async () => {
      connected(-1000);
      answers['/v1/oauth/token'] = answer(400, { code: 'invalid_grant' });
      expect(await failure(service.getDesigns('me', {}))).toEqual({
        status: 409,
        message: 'Connect Canva again to continue',
      });
      expect(table.has('me')).toBe(false);
      expect(redis.size).toBe(0);
    });

    it('keeps the connection when Canva has a problem', async () => {
      connected(-1000);
      answers['/v1/oauth/token'] = answer(500, {});
      expect((await failure(service.getDesigns('me', {}))).status).toBe(400);
      expect(table.has('me')).toBe(true);
    });
  });

  describe('Importing a design', () => {
    const job = (overrides: any = {}) =>
      answer(200, {
        job: {
          id: 'E1',
          status: 'success',
          urls: ['https://files.canva/1.png', 'https://files.canva/2.png'],
          ...overrides,
        },
      });

    beforeEach(() => {
      connected();
      answers['/v1/exports'] = answer(200, {
        job: { id: 'E1', status: 'in_progress' },
      });
      answers['/v1/exports/E1'] = job();
    });

    it('saves the files of the job once, named after the design', async () => {
      await service.startExport('me', { designId: 'D1', format: 'png' });
      // the addresses stay on the server
      expect(await service.getExport('me', 'E1')).toEqual({
        id: 'E1',
        status: 'success',
      });
      const results = await Promise.all([
        service.importExport('org', 'me', 'E1'),
        service.importExport('org', 'me', 'E1'),
      ]);
      expect(results.map((p) => p.status).sort()).toEqual([
        'in_progress',
        'success',
      ]);
      expect(await service.importExport('org', 'me', 'E1')).toMatchObject({
        status: 'success',
        media: [{ id: 'media-1.png' }, { id: 'media-2.png' }],
      });
      expect(media.uploadFromUrl.mock.calls).toEqual([
        ['org', 'https://files.canva/1.png', false, 'Summer sale 1.png'],
        ['org', 'https://files.canva/2.png', false, 'Summer sale 2.png'],
      ]);
    });

    it('is refused for the job of someone else', async () => {
      answers['/v1/exports/E1'] = answer(403, { code: 'permission_denied' });
      await failure(service.importExport('org', 'me', 'E1'));
      expect(media.uploadFromUrl).not.toHaveBeenCalled();
    });

    it('leaves nothing behind when a file fails, and can be tried again', async () => {
      media.uploadFromUrl.mockImplementationOnce(async () => {
        throw new HttpException('Failed to fetch URL', 400);
      });
      expect(
        (await failure(service.importExport('org', 'me', 'E1'))).message
      ).toContain('could not be loaded from Canva');
      expect(media.deleteMedia).toHaveBeenCalledWith('org', 'media-2.png');
      expect((await service.importExport('org', 'me', 'E1')).status).toBe(
        'success'
      );
    });

    it('stops at 35 pages', async () => {
      answers['/v1/exports/E1'] = job({
        urls: [...new Array(36)].map((_, i) => `https://files.canva/${i}.png`),
      });
      expect(
        (await failure(service.importExport('org', 'me', 'E1'))).message
      ).toContain('35 pages');
      expect(media.uploadFromUrl).not.toHaveBeenCalled();
    });

    it.each([
      ['license_required', 'paid Canva elements'],
      ['approval_required', 'approved in Canva'],
      ['internal_failure', 'could not export'],
    ])('explains %s', async (code, text) => {
      answers['/v1/exports/E1'] = job({ status: 'failed', error: { code } });
      const { status, message } = await service.getExport('me', 'E1');
      expect(status).toBe('failed');
      expect(message).toContain(text);
    });
  });

  describe('The Canva app', () => {
    it('is only saved when Canva knows it', async () => {
      answers['/v1/oauth/introspect'] = answer(401, {
        code: 'invalid_access_token',
      });
      await failure(
        service.saveSettings({ clientId: 'OC-2', clientSecret: 'wrong' })
      );
      expect(app!.clientId).toBe('OC-1');
    });

    it('keeps the secret and the connections of the same app', async () => {
      connected();
      await service.saveSettings({ clientId: 'OC-1' });
      expect(app!.clientSecret).toBe('app-secret');
      expect(table.has('me')).toBe(true);
      await failure(service.saveSettings({ clientId: 'OC-2' }));
      await service.saveSettings({ clientId: 'OC-2', clientSecret: 'new' });
      expect(table.has('me')).toBe(false);
    });
  });

  describe('For the assistant', () => {
    const job = (body: object, path = 'success') =>
      answer(200, { job: { id: 'J1', status: path, ...body } });

    beforeEach(() => {
      connected();
      answers['/v1/brand-templates/T1/dataset'] = answer(200, {
        dataset: { Headline: { type: 'text' }, Photo: { type: 'image' } },
      });
      answers['/v1/asset-uploads'] = job({ asset: { id: 'A1' } });
      answers['/v1/autofills'] = job({}, 'in_progress');
      answers['/v1/autofills/J1'] = job({
        result: {
          type: 'create_design',
          design: { id: 'D9', urls: { edit_url: 'https://canva/edit' } },
        },
      });
    });

    it('fills a template with texts and images', async () => {
      const made = await service.fillTemplate('me', {
        templateId: 'T1',
        texts: { Headline: 'Sale' },
        images: { Photo: Buffer.from('photo') },
      });
      expect(made).toMatchObject({ id: 'D9', editUrl: 'https://canva/edit' });
      const [upload] = of('/v1/asset-uploads');
      expect(Buffer.from(upload.options.body).toString()).toBe('photo');
      expect(upload.options.headers['Content-Type']).toBe(
        'application/octet-stream'
      );
      expect(JSON.parse(of('/v1/autofills')[0].options.body).data).toEqual({
        Headline: { type: 'text', text: 'Sale' },
        Photo: { type: 'image', asset_id: 'A1' },
      });
    });

    it('names the fields when one does not exist', async () => {
      const { message } = await failure(
        service.fillTemplate('me', { templateId: 'T1', texts: { Title: 'x' } })
      );
      expect(message).toContain('Headline (text), Photo (image)');
      expect(of('/v1/autofills')).toEqual([]);
    });

    it('puts a design of QueueUp in Canva as an editable one', async () => {
      answers['/v1/imports'] = job({
        result: { designs: [{ id: 'D8', urls: {} }] },
      });
      expect(
        (await service.importDesign('me', 'Diwali ✨ sale', Buffer.from('pdf')))
          .id
      ).toBe('D8');
      const metadata = JSON.parse(
        of('/v1/imports')[0].options.headers['Import-Metadata']
      );
      expect(Buffer.from(metadata.title_base64, 'base64').toString()).toBe(
        'Diwali ✨ sale'
      );
    });

    it('brings a design into the media library', async () => {
      answers['/v1/exports'] = answer(200, {
        job: { id: 'E1', status: 'in_progress' },
      });
      answers['/v1/exports/E1'] = answer(200, {
        job: { id: 'E1', status: 'success', urls: ['https://canva/1.png'] },
      });
      const { media: files } = await service.bringDesign('org', 'me', {
        designId: 'D1',
        format: 'png',
      });
      expect(files.map((p) => p.id)).toEqual(['media-1.png']);
    });
  });
});
