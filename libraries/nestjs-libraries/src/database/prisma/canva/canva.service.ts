import { HttpException, Injectable } from '@nestjs/common';
import { User } from '@prisma/client';
import { createHash, randomBytes } from 'crypto';
import { CanvaRepository } from '@gitroom/nestjs-libraries/database/prisma/canva/canva.repository';
import {
  CanvaApp,
  InstanceSettingsService,
} from '@gitroom/nestjs-libraries/database/prisma/instance-settings/instance.settings.service';
import { MediaService } from '@gitroom/nestjs-libraries/database/prisma/media/media.service';
import { ioRedis } from '@gitroom/nestjs-libraries/redis/redis.service';
import { timer } from '@gitroom/helpers/utils/timer';
import {
  CANVA_SIZES,
  CanvaCallbackDto,
  CanvaDesignsDto,
  CanvaExportDto,
  CanvaSettingsDto,
  CreateCanvaDesignDto,
} from '@gitroom/nestjs-libraries/dtos/canva/canva.dto';

const API_URL = process.env.CANVA_API_URL || 'https://api.canva.com/rest';
const AUTHORIZE_URL =
  process.env.CANVA_AUTHORIZE_URL ||
  'https://www.canva.com/api/oauth/authorize';
const SCOPES =
  'design:content:read design:content:write design:meta:read asset:read asset:write brandtemplate:meta:read brandtemplate:content:read profile:read';

const TIMEOUT = 20 * 1000;
const PAGE_SIZE = 24;
const STATE_SECONDS = 10 * 60;
const REFRESH_LOCK_SECONDS = 60;
const REFRESH_WAIT = 25 * 1000;
// Canva keeps the exported files for a day
const EXPORT_SECONDS = 24 * 60 * 60;
const IMPORT_SECONDS = 30 * 60;
// a request is cut off after 60 seconds (nginx)
const IMPORT_WAIT = 15 * 1000;
const IMPORT_AT_ONCE = 5;
const MAX_PAGES = 35;
// how long the assistant waits in one step, all jobs of Canva together
const JOB_WAIT = 40 * 1000;
const TEMPLATES = 8;

const EXPORT_FORMATS: Record<CanvaExportDto['format'], object> = {
  // regular: pro needs a paid plan for some elements
  png: { type: 'png', export_quality: 'regular' },
  pdf: { type: 'pdf', export_quality: 'regular' },
  // the shape of the design is kept, also a vertical one
  mp4: { type: 'mp4', export_quality: 'regular', quality: 'horizontal_1080p' },
};

const EXPORT_PROBLEMS: Record<string, string> = {
  license_required:
    'This design uses paid Canva elements. Buy them in Canva or replace them, then try again',
  approval_required:
    'This design has to be approved in Canva before it can be used',
  internal_failure: 'Canva could not export this design, try again',
};

const JOB_PROBLEMS: Record<string, string> = {
  trial_quota_exceeded:
    'The free uses of templates in Canva are over, they need a paid Canva plan',
};

interface CanvaAnswer {
  ok: boolean;
  status: number;
  body: any;
}

// the values by the names of the fields
interface CanvaTemplateFill {
  templateId: string;
  title?: string;
  texts?: Record<string, string>;
  images?: Record<string, Buffer>;
}

export interface CanvaImport {
  status: 'in_progress' | 'success' | 'failed';
  media?: { id: string; path: string }[];
  message?: string;
}

// Never a 401, it signs the user out of QueueUp
const problem = (message: string) => new HttpException({ message }, 400);
const notConnected = () =>
  new HttpException({ message: 'Connect Canva again to continue' }, 409);

// Every member uses their own Canva account, through the one Canva app the
// instance admin set up in Settings
@Injectable()
export class CanvaService {
  constructor(
    private _canvaRepository: CanvaRepository,
    private _instanceSettingsService: InstanceSettingsService,
    private _mediaService: MediaService
  ) {}

  async getStatus(user: User) {
    const configured = !!(await this._instanceSettingsService.getCanvaApp());
    const connection = configured
      ? await this._canvaRepository.getConnection(user.id)
      : null;
    return {
      configured,
      connected: !!connection,
      name: connection?.name || null,
      canManage: await this._instanceSettingsService.canManageInstance(user),
    };
  }

  // the secret never leaves the server
  async getSettings() {
    const app = await this._instanceSettingsService.getCanvaApp();
    return {
      configured: !!app,
      clientId: app?.clientId || '',
      redirectUrl: this.redirectUrl(),
    };
  }

  async saveSettings(body: CanvaSettingsDto) {
    const current = await this._instanceSettingsService.getCanvaApp();
    const sameApp = current?.clientId === body.clientId;
    const app = {
      clientId: body.clientId,
      clientSecret:
        body.clientSecret || (sameApp && current?.clientSecret) || '',
    };
    if (!app.clientSecret) {
      throw problem('Enter the client secret');
    }

    // asks about a token that doesn't exist, only to see if the app is known
    const answer = await this.askWithApp(app, '/v1/oauth/introspect', {
      token: 'check',
    });
    if (answer.status === 401 || answer.body.code === 'invalid_client') {
      throw problem(
        'Canva does not accept this Client ID and secret. Copy both again, or generate a new secret in Canva'
      );
    }

    await this._instanceSettingsService.saveCanvaApp(app);
    if (!sameApp) {
      await this._canvaRepository.deleteAllConnections();
    }
    return this.getSettings();
  }

  async removeSettings() {
    await this._instanceSettingsService.saveCanvaApp(null);
    await this._canvaRepository.deleteAllConnections();
    return this.getSettings();
  }

  async connect(userId: string) {
    const { clientId } = await this.getApp();
    const state = randomBytes(48).toString('base64url');
    const verifier = randomBytes(96).toString('base64url');
    await ioRedis.set(
      this.stateKey(userId, state),
      verifier,
      'EX',
      STATE_SECONDS
    );
    const params = new URLSearchParams({
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
      scope: SCOPES,
      response_type: 'code',
      client_id: clientId,
      state,
      redirect_uri: this.redirectUrl(),
    });
    // Canva shows %20 between the scopes in its docs
    return {
      url: `${AUTHORIZE_URL}?${params.toString().replace(/\+/g, '%20')}`,
    };
  }

  async callback(userId: string, { code, state }: CanvaCallbackDto) {
    const app = await this.getApp();
    const key = this.stateKey(userId, state);
    const verifier = await ioRedis.get(key);
    // del answers 0 to the second of two requests with the same state
    if (!verifier || !(await ioRedis.del(key))) {
      throw problem(
        'This Canva sign-in expired or was started by another account. Close this window and connect again'
      );
    }

    const answer = await this.askWithApp(app, '/v1/oauth/token', {
      grant_type: 'authorization_code',
      code,
      code_verifier: verifier,
      redirect_uri: this.redirectUrl(),
    });
    if (!answer.ok || !answer.body.access_token || !answer.body.refresh_token) {
      throw this.signInProblem(answer);
    }

    // only shown to the user, it works without
    const profile = await this.ask('/v1/users/me/profile', {
      headers: { Authorization: `Bearer ${answer.body.access_token}` },
    }).catch((): null => null);
    const name = profile?.body.profile?.display_name;

    await this._canvaRepository.saveConnection(userId, {
      ...(await this.encryptTokens(answer.body)),
      name: typeof name === 'string' ? name.slice(0, 200) : null,
    });
    return { connected: true };
  }

  async disconnect(userId: string) {
    const connection = await this._canvaRepository.getTokens(userId);
    await this._canvaRepository.deleteConnection(userId);
    try {
      const app = await this._instanceSettingsService.getCanvaApp();
      if (connection && app) {
        await this.askWithApp(app, '/v1/oauth/revoke', {
          token: await this._instanceSettingsService.decryptToken(
            connection.refreshToken
          ),
        });
      }
    } catch (err) {
      /** it is gone here, that is what counts **/
    }
    return { connected: false };
  }

  async isConnected(userId: string) {
    return (
      !!(await this._instanceSettingsService.getCanvaApp()) &&
      !!(await this._canvaRepository.getConnection(userId))
    );
  }

  // the brand templates that can be filled in, with the fields they have
  async getTemplates(userId: string, query?: string) {
    const params = new URLSearchParams({
      dataset: 'non_empty',
      limit: String(TEMPLATES),
      ...(query ? { query } : {}),
    });
    const { items } = await this.askAs(userId, `/v1/brand-templates?${params}`);
    const templates = await Promise.all(
      ((items || []) as any[]).slice(0, TEMPLATES).map(async (template) => ({
        id: template.id as string,
        title: (template.title || '') as string,
        // one that can't be read doesn't hide the others
        fields: await this.getFields(userId, template.id).catch(() => []),
      }))
    );
    return templates.filter((p) => p.fields.length);
  }

  private async getFields(userId: string, templateId: string) {
    const { dataset } = await this.askAs(
      userId,
      `/v1/brand-templates/${templateId}/dataset`
    );
    return Object.entries<any>(dataset || {}).map(([name, field]) => ({
      name,
      type: field.type as string,
    }));
  }

  // a new design from a template, with these texts and images in its fields
  async fillTemplate(
    userId: string,
    { templateId, title, texts, images }: CanvaTemplateFill,
    until = Date.now() + JOB_WAIT
  ) {
    const fields = await this.getFields(userId, templateId);
    // Canva skips a field it doesn't know without saying so
    const check = (names: string[], type: string) => {
      const wrong = names.find(
        (name) => !fields.some((p) => p.name === name && p.type === type)
      );
      if (wrong) {
        throw problem(
          `The template has no ${type} field "${wrong}". It has: ${fields
            .map((p) => `${p.name} (${p.type})`)
            .join(', ')}`
        );
      }
    };
    check(Object.keys(texts || {}), 'text');
    check(Object.keys(images || {}), 'image');

    const assets = await Promise.all(
      Object.entries(images || {}).map(
        async ([name, image]) =>
          [
            name,
            {
              type: 'image',
              asset_id: await this.uploadAsset(userId, name, image, until),
            },
          ] as const
      )
    );
    const { job } = await this.askAs(userId, '/v1/autofills', {
      type: 'create_from_brand_template',
      brand_template_id: templateId,
      ...(title ? { title } : {}),
      data: {
        ...Object.fromEntries(
          Object.entries(texts || {}).map(([name, text]) => [
            name,
            { type: 'text', text },
          ])
        ),
        ...Object.fromEntries(assets),
      },
    });
    const { result } = await this.waitForJob(
      userId,
      '/v1/autofills',
      job,
      until
    );
    return this.toDesign(result.design);
  }

  // an editable copy in Canva of a design made here
  async importDesign(
    userId: string,
    title: string,
    pdf: Buffer,
    until = Date.now() + JOB_WAIT
  ) {
    const { job } = await this.askAs(userId, '/v1/imports', pdf, {
      'Import-Metadata': JSON.stringify({
        title_base64: this.toName(title),
        mime_type: 'application/pdf',
      }),
    });
    const { result } = await this.waitForJob(userId, '/v1/imports', job, until);
    if (!result.designs?.length) {
      throw problem('Canva could not open this design, try again');
    }
    return this.toDesign(result.designs[0]);
  }

  // The files of a design in the media library. Without files it takes longer:
  // ask again with the id of the export
  async bringDesign(
    orgId: string,
    userId: string,
    body: CanvaExportDto,
    exportId?: string,
    // the files can take IMPORT_WAIT more
    until = Date.now() + JOB_WAIT - IMPORT_WAIT
  ) {
    const id = exportId || (await this.startExport(userId, body)).id;
    while (Date.now() < until) {
      const { status, message } = await this.getExport(userId, id);
      if (status === 'failed') {
        throw problem(message!);
      }
      if (status === 'success') {
        const { media } = await this.importExport(orgId, userId, id);
        if (media) {
          return { exportId: id, media };
        }
      }
      await timer(1500);
    }
    return { exportId: id, media: [] };
  }

  private async uploadAsset(
    userId: string,
    name: string,
    image: Buffer,
    until: number
  ) {
    const { job } = await this.askAs(userId, '/v1/asset-uploads', image, {
      'Asset-Upload-Metadata': JSON.stringify({
        name_base64: this.toName(name),
      }),
    });
    const { asset } = await this.waitForJob(
      userId,
      '/v1/asset-uploads',
      job,
      until
    );
    return asset.id as string;
  }

  // a name can have 50 characters
  private toName(name: string) {
    return Buffer.from(
      [...name.replace(/\s+/g, ' ').trim()].slice(0, 50).join('') || 'QueueUp'
    ).toString('base64');
  }

  private async waitForJob(
    userId: string,
    path: string,
    job: any,
    until: number
  ) {
    while (job.status === 'in_progress') {
      if (Date.now() > until) {
        throw problem(
          'Canva needs longer than usual. Look in Canva if the design is there before you try again'
        );
      }
      await timer(1000);
      ({ job } = await this.askAs(userId, `${path}/${job.id}`));
    }
    if (job.status !== 'success') {
      throw problem(
        JOB_PROBLEMS[job.error?.code] || 'Canva could not do this, try again'
      );
    }
    return job;
  }

  async getDesigns(userId: string, { query, continuation }: CanvaDesignsDto) {
    const params = new URLSearchParams({
      sort_by: 'modified_descending',
      limit: String(PAGE_SIZE),
      ...(query ? { query } : {}),
      ...(continuation ? { continuation } : {}),
    });
    const { items, continuation: next } = await this.askAs(
      userId,
      `/v1/designs?${params}`
    );
    return {
      designs: ((items || []) as any[]).map((design) => this.toDesign(design)),
      continuation: next || null,
    };
  }

  async createDesign(userId: string, { size }: CreateCanvaDesignDto) {
    const { design } = await this.askAs(userId, '/v1/designs', {
      type: 'type_and_asset',
      design_type: { type: 'custom', ...CANVA_SIZES[size] },
    });
    return this.toDesign(design);
  }

  async startExport(userId: string, { designId, format }: CanvaExportDto) {
    const { design } = await this.askAs(userId, `/v1/designs/${designId}`);
    if (format === 'png' && design.page_count > MAX_PAGES) {
      throw this.tooManyPages();
    }
    const { job } = await this.askAs(userId, '/v1/exports', {
      design_id: designId,
      format: EXPORT_FORMATS[format],
    });
    // the job doesn't say which design it is, the files are named after it
    await ioRedis.set(
      `canva:export:${userId}:${job.id}`,
      JSON.stringify({ title: design.title || '', format }),
      'EX',
      EXPORT_SECONDS
    );
    return this.toExport(job);
  }

  async getExport(userId: string, id: string) {
    const { job } = await this.askAs(userId, `/v1/exports/${id}`);
    return this.toExport(job);
  }

  // Asked again while it is in progress: loading the files can take longer
  // than a request may. A second click gets the files of the first
  async importExport(
    orgId: string,
    userId: string,
    id: string
  ): Promise<CanvaImport> {
    const key = `canva:import:${orgId}:${userId}:${id}`;
    const started = await ioRedis.get(key);
    if (started) {
      return this.toImport(key, JSON.parse(started));
    }

    // the addresses never come from the browser, only from a job of this user
    const { job } = await this.askAs(userId, `/v1/exports/${id}`);
    const urls: string[] = job.urls || [];
    if (job.status !== 'success' || !urls.length) {
      throw problem(
        this.toExport(job).message || 'Canva is still preparing this design'
      );
    }
    if (urls.length > MAX_PAGES) {
      throw this.tooManyPages();
    }

    const first = await ioRedis.set(
      key,
      JSON.stringify({ status: 'in_progress' }),
      'EX',
      IMPORT_SECONDS,
      'NX'
    );
    if (first !== 'OK') {
      return { status: 'in_progress' };
    }

    const importing = this.saveFiles(orgId, userId, id, urls)
      .then((media): CanvaImport => ({ status: 'success', media }))
      .catch(
        (err): CanvaImport => ({
          status: 'failed',
          message:
            err instanceof HttpException &&
            err.message !== 'Failed to fetch URL'
              ? err.message
              : 'The files could not be loaded from Canva, try again',
        })
      )
      .then(async (result) => {
        await ioRedis
          .set(key, JSON.stringify(result), 'EX', EXPORT_SECONDS)
          .catch(() => {});
        return result;
      });

    return this.toImport(
      key,
      await Promise.race([
        importing,
        timer(IMPORT_WAIT).then((): CanvaImport => ({ status: 'in_progress' })),
      ])
    );
  }

  private async toImport(key: string, result: CanvaImport) {
    if (result.status === 'failed') {
      // it can be tried again
      await ioRedis.del(key);
      throw problem(result.message!);
    }
    return result;
  }

  private async saveFiles(
    orgId: string,
    userId: string,
    id: string,
    urls: string[]
  ) {
    const { title, format } = JSON.parse(
      (await ioRedis.get(`canva:export:${userId}:${id}`)) || '{}'
    );
    const nameOf = (page: number) =>
      title
        ? `${title.slice(0, 150)}${
            urls.length > 1 ? ` ${page + 1}` : ''
          }.${format}`
        : undefined;

    const saved: Awaited<ReturnType<MediaService['saveFile']>>[] = [];
    for (let page = 0; page < urls.length; page += IMPORT_AT_ONCE) {
      const results = await Promise.allSettled(
        urls
          .slice(page, page + IMPORT_AT_ONCE)
          .map((url, index) =>
            this._mediaService.uploadFromUrl(
              orgId,
              url,
              false,
              nameOf(page + index)
            )
          )
      );
      for (const result of results) {
        if (result.status === 'fulfilled') {
          saved.push(result.value);
        }
      }
      const failed = results.find(
        (p): p is PromiseRejectedResult => p.status === 'rejected'
      );
      if (failed) {
        // half a design is of no use in the library
        await Promise.allSettled(
          saved.map((media) => this._mediaService.deleteMedia(orgId, media.id))
        );
        throw failed.reason;
      }
    }
    return saved.map(({ id, path, name, originalName, thumbnail, alt }) => ({
      id,
      path,
      name,
      originalName,
      thumbnail,
      alt,
    }));
  }

  private toDesign(design: any) {
    return {
      id: design.id as string,
      title: (design.title || '') as string,
      thumbnail: (design.thumbnail?.url || null) as string | null,
      editUrl: design.urls?.edit_url as string,
    };
  }

  private toExport(job: any): { id: string; status: string; message?: string } {
    return {
      id: job.id,
      status: job.status,
      ...(job.status === 'failed'
        ? {
            message:
              EXPORT_PROBLEMS[job.error?.code] ||
              EXPORT_PROBLEMS.internal_failure,
          }
        : {}),
    };
  }

  private tooManyPages() {
    return problem(
      `This design has more than ${MAX_PAGES} pages. Choose PDF, or make a copy in Canva with fewer pages`
    );
  }

  private redirectUrl() {
    return `${(process.env.FRONTEND_URL || '').replace(
      /\/+$/,
      ''
    )}/canva/callback`;
  }

  // another user doesn't find the state
  private stateKey(userId: string, state: string) {
    return `canva:state:${userId}:${state}`;
  }

  private async getApp() {
    const app = await this._instanceSettingsService.getCanvaApp();
    if (!app) {
      throw problem('Canva is not set up yet, ask your admin');
    }
    return app;
  }

  private async encryptTokens(body: any) {
    return {
      accessToken: await this._instanceSettingsService.encryptToken(
        body.access_token
      ),
      refreshToken: await this._instanceSettingsService.encryptToken(
        body.refresh_token
      ),
      expiresAt: new Date(Date.now() + (Number(body.expires_in) || 0) * 1000),
    };
  }

  // The access token of the user, a new one when it runs out or Canva refused
  // it. A refresh token works once: one request uses it, the others wait for
  // the token it gets.
  private async getAccessToken(userId: string, refused?: string) {
    const lock = `canva:refresh:${userId}`;
    const until = Date.now() + REFRESH_WAIT;
    while (Date.now() < until) {
      const { accessToken } = await this.readTokens(userId, refused);
      if (accessToken) {
        return accessToken;
      }
      const locked = await ioRedis.set(
        lock,
        '1',
        'EX',
        REFRESH_LOCK_SECONDS,
        'NX'
      );
      if (locked === 'OK') {
        try {
          // they can be replaced between the reading and the lock
          const tokens = await this.readTokens(userId, refused);
          return (
            tokens.accessToken ||
            (await this.refresh(userId, tokens.used, tokens.refreshToken))
          );
        } finally {
          await ioRedis.del(lock);
        }
      }
      await timer(250);
    }
    throw problem('Canva did not answer, try again in a moment');
  }

  private async readTokens(userId: string, refused?: string) {
    const connection = await this._canvaRepository.getTokens(userId);
    if (!connection) {
      throw notConnected();
    }
    try {
      const accessToken = await this._instanceSettingsService.decryptToken(
        connection.accessToken
      );
      return {
        accessToken:
          accessToken !== refused &&
          connection.expiresAt.getTime() > Date.now() + 60 * 1000
            ? accessToken
            : undefined,
        refreshToken: await this._instanceSettingsService.decryptToken(
          connection.refreshToken
        ),
        // as it is stored
        used: connection.refreshToken,
      };
    } catch (err) {
      // the secret of the server changed
      await this._canvaRepository.deleteConnection(
        userId,
        connection.refreshToken
      );
      throw notConnected();
    }
  }

  private async refresh(userId: string, used: string, refreshToken: string) {
    const answer = await this.askWithApp(
      await this.getApp(),
      '/v1/oauth/token',
      { grant_type: 'refresh_token', refresh_token: refreshToken }
    );
    if (answer.body.code === 'invalid_grant') {
      await this._canvaRepository.deleteConnection(userId, used);
      throw notConnected();
    }
    if (!answer.ok || !answer.body.access_token || !answer.body.refresh_token) {
      throw this.signInProblem(answer);
    }
    const replaced = await this._canvaRepository.replaceTokens(
      userId,
      used,
      await this.encryptTokens(answer.body)
    );
    if (!replaced) {
      throw notConnected();
    }
    return answer.body.access_token as string;
  }

  // a request to Canva as the user, a POST when there is something to send
  private async askAs(
    userId: string,
    path: string,
    data?: object | Buffer,
    headers?: Record<string, string>
  ) {
    const file = Buffer.isBuffer(data);
    const send = (token: string) =>
      this.ask(path, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': file
            ? 'application/octet-stream'
            : 'application/json',
          ...headers,
        },
        ...(data
          ? {
              method: 'POST',
              body: file ? new Uint8Array(data) : JSON.stringify(data),
            }
          : {}),
      });
    const token = await this.getAccessToken(userId);
    let answer = await send(token);
    if (answer.status === 401) {
      answer = await send(await this.getAccessToken(userId, token));
    }
    if (!answer.ok) {
      throw this.requestProblem(answer);
    }
    return answer.body;
  }

  private askWithApp(
    { clientId, clientSecret }: CanvaApp,
    path: string,
    form: Record<string, string>
  ) {
    return this.ask(path, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(
          `${clientId}:${clientSecret}`
        ).toString('base64')}`,
      },
      body: new URLSearchParams(form),
    });
  }

  private async ask(path: string, options: RequestInit): Promise<CanvaAnswer> {
    try {
      const response = await fetch(`${API_URL}${path}`, {
        ...options,
        signal: AbortSignal.timeout(TIMEOUT),
      });
      const body = await response.json().catch(() => ({}));
      return {
        ok: response.ok,
        status: response.status,
        // the OAuth routes can answer with error instead of code
        body: { ...body, code: body?.code || body?.error },
      };
    } catch (err) {
      throw problem('Canva did not answer, try again in a moment');
    }
  }

  private signInProblem(answer: CanvaAnswer) {
    if (answer.body.code === 'invalid_grant') {
      return problem(
        'The Canva sign-in expired. Close this window and connect again'
      );
    }
    // invalid_access_token is the answer to a wrong secret
    if (['invalid_client', 'invalid_access_token'].includes(answer.body.code)) {
      return problem(
        'Canva does not accept the Client ID and secret of QueueUp. Ask your admin to check them in Settings > Design & media tools'
      );
    }
    return this.requestProblem(answer);
  }

  private requestProblem({ status, body }: CanvaAnswer) {
    if (status === 429) {
      return problem('Too many requests to Canva, wait a minute and try again');
    }
    if (['missing_scope', 'invalid_scope'].includes(body.code)) {
      return problem(
        'The Canva app has too few permissions. Ask your admin to check the scopes in Settings > Design & media tools, then disconnect Canva and connect again'
      );
    }
    if (EXPORT_PROBLEMS[body.code]) {
      return problem(EXPORT_PROBLEMS[body.code]);
    }
    if (status === 403) {
      return problem('Your Canva account has no access to this');
    }
    if (status === 404) {
      return problem('This was not found in Canva, it may be deleted');
    }
    if (/not supported/i.test(body.message)) {
      return problem(
        'Canva cannot export this design in this format, choose another one'
      );
    }
    return problem('Canva could not do this, try again in a moment');
  }
}
