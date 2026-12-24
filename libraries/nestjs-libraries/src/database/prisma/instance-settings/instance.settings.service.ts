import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { User } from '@prisma/client';
import { InstanceSettingsRepository } from '@gitroom/nestjs-libraries/database/prisma/instance-settings/instance.settings.repository';
import { EncryptionService } from '@gitroom/nestjs-libraries/services/encryption.service';
import { AuthService } from '@gitroom/helpers/auth/auth.service';
import {
  AiConnection,
  AiConnections,
  getAiConnection,
  getDesignConnection,
  getImageConnection,
  setAiConnections,
} from '@gitroom/nestjs-libraries/openai/ai.connection';
import {
  AI_PROVIDERS,
  getAiProvider,
} from '@gitroom/nestjs-libraries/openai/ai.providers';

export type UpdaterMode = 'commit' | 'release';

export interface UpdaterSettings {
  repo: string;
  mode: UpdaterMode;
  branch: string;
  includePrereleases: boolean;
  autoCheck: boolean;
  // stored encrypted, never sent to the client
  token?: string;
}

export const UPDATER_SETTINGS_KEY = 'updater';
export const DEFAULT_UPDATER_SETTINGS: UpdaterSettings = {
  repo: 'narendersinghh/QueueUp',
  mode: 'commit',
  branch: 'main',
  includePrereleases: false,
  autoCheck: true,
};

export interface LegalPages {
  companyName: string;
  contactEmail: string;
  address?: string;
  website?: string;
  effectiveDate?: string;
  privacy?: string;
  terms?: string;
  dataDeletion?: string;
  // the agency's own notes on /docs/start
  docsNotes?: string;
}

export const LEGAL_PAGES_KEY = 'legalPages';
export const DEFAULT_LEGAL_PAGES: LegalPages = {
  companyName: '',
  contactEmail: '',
};

// { x: 5 } = tell the instance admins when the X balance is below $5
export const CREDIT_LIMITS_KEY = 'creditLimits';
export const DEFAULT_CREDIT_LIMIT = 5;

export const AI_SETTINGS_KEY = 'ai';
const AI_KEY_INTERVAL = 60 * 1000;

// the keys are stored encrypted. openaiKey: how it was saved when OpenAI was
// the only service
interface StoredAiSettings {
  openaiKey?: string;
  text?: AiConnection;
  design?: AiConnection;
  image?: AiConnection;
}

export const CANVA_SETTINGS_KEY = 'canva';

// the secret is stored encrypted
export interface CanvaApp {
  clientId: string;
  clientSecret: string;
}

// Details set on the server (LEGAL_* in the compose file) fill what the
// instance admin has not saved in Settings → Legal pages
const legalPagesFromEnv = (): Partial<LegalPages> =>
  Object.fromEntries(
    Object.entries({
      companyName: process.env.LEGAL_COMPANY_NAME,
      contactEmail: process.env.LEGAL_CONTACT_EMAIL,
      address: process.env.LEGAL_ADDRESS,
      website: process.env.LEGAL_WEBSITE,
      effectiveDate: process.env.LEGAL_EFFECTIVE_DATE,
    }).filter(([, v]) => !!v?.trim())
  );

// Without an encryption provider (ENCRYPTION_PROVIDER) the EncryptionService
// stores values plain, the token is then encrypted with the JWT secret like the
// OAuth app secrets, so it is never stored plain
const FIXED_ENCRYPTION_PREFIX = 'jwt:';

@Injectable()
export class InstanceSettingsService implements OnModuleInit, OnModuleDestroy {
  private _aiKeyTimer?: NodeJS.Timeout;

  constructor(
    private _instanceSettingsRepository: InstanceSettingsRepository,
    private _encryptionService: EncryptionService
  ) {}

  // The AI service saved in Settings is put where every client reads it. The
  // other processes (orchestrator) pick up a change within a minute.
  async onModuleInit() {
    const load = () =>
      this.loadAiConnections().catch((err) => {
        console.error('Could not load the AI settings:', err?.message);
      });
    this._aiKeyTimer = setInterval(load, AI_KEY_INTERVAL);
    this._aiKeyTimer.unref();
    await load();
  }

  onModuleDestroy() {
    if (this._aiKeyTimer) {
      clearInterval(this._aiKeyTimer);
    }
  }

  // An instance admin (User.isSuperAdmin) can manage the instance. An instance
  // that has none is managed by the super admin of its oldest organization,
  // the account that installed it.
  async canManageInstance(user: User) {
    if (user?.isSuperAdmin) {
      return true;
    }

    if (
      !user?.id ||
      (await this._instanceSettingsRepository.hasInstanceAdmin())
    ) {
      return false;
    }

    return this._instanceSettingsRepository.isSuperAdminOfOldestOrganization(
      user.id
    );
  }

  getInstanceAdmins() {
    return this._instanceSettingsRepository.getInstanceAdmins();
  }

  async getCreditLimits(): Promise<Record<string, number>> {
    try {
      return JSON.parse(
        (await this._instanceSettingsRepository.getSetting(
          CREDIT_LIMITS_KEY
        )) || '{}'
      );
    } catch (err) {
      return {};
    }
  }

  async setCreditLimit(identifier: string, limit: number) {
    await this._instanceSettingsRepository.setSetting(
      CREDIT_LIMITS_KEY,
      JSON.stringify({ ...(await this.getCreditLimits()), [identifier]: limit })
    );
  }

  async getUpdaterSettings(): Promise<UpdaterSettings> {
    const value = await this._instanceSettingsRepository.getSetting(
      UPDATER_SETTINGS_KEY
    );

    let stored: Partial<UpdaterSettings> = {};
    try {
      stored = value ? JSON.parse(value) : {};
    } catch {
      stored = {};
    }

    return { ...DEFAULT_UPDATER_SETTINGS, ...stored };
  }

  async getUpdaterToken() {
    const { token } = await this.getUpdaterSettings();
    if (!token) {
      return undefined;
    }

    return this.decryptToken(token);
  }

  // token: undefined keeps the stored token, null removes it
  async saveUpdaterSettings(
    settings: Omit<UpdaterSettings, 'token'>,
    token?: string | null
  ) {
    const current = await this.getUpdaterSettings();
    const newToken =
      token === null
        ? undefined
        : token
        ? await this.encryptToken(token)
        : current.token;

    await this._instanceSettingsRepository.setSetting(
      UPDATER_SETTINGS_KEY,
      JSON.stringify({
        repo: settings.repo,
        mode: settings.mode,
        branch: settings.branch,
        includePrereleases: settings.includePrereleases,
        autoCheck: settings.autoCheck,
        ...(newToken ? { token: newToken } : {}),
      })
    );
  }

  // public: shown to anyone on /legal/* and /docs/start, holds nothing secret
  async getLegalPages(): Promise<LegalPages> {
    const value = await this._instanceSettingsRepository.getSetting(
      LEGAL_PAGES_KEY
    );
    let saved: Partial<LegalPages> = {};
    try {
      saved = value ? JSON.parse(value) : {};
    } catch {}
    const filled = Object.fromEntries(
      Object.entries(saved).filter(([, v]) => !!v)
    );
    return { ...DEFAULT_LEGAL_PAGES, ...legalPagesFromEnv(), ...filled };
  }

  async saveLegalPages(pages: LegalPages) {
    await this._instanceSettingsRepository.setSetting(
      LEGAL_PAGES_KEY,
      JSON.stringify({
        companyName: pages.companyName || '',
        contactEmail: pages.contactEmail || '',
        address: pages.address || undefined,
        website: pages.website || undefined,
        effectiveDate: pages.effectiveDate || undefined,
        privacy: pages.privacy?.trim() || undefined,
        terms: pages.terms?.trim() || undefined,
        dataDeletion: pages.dataDeletion?.trim() || undefined,
        docsNotes: pages.docsNotes?.trim() || undefined,
      })
    );
    return this.getLegalPages();
  }

  private async getStoredAiSettings(): Promise<StoredAiSettings> {
    const value = await this._instanceSettingsRepository.getSetting(
      AI_SETTINGS_KEY
    );
    const { openaiKey, ...stored }: StoredAiSettings = value
      ? JSON.parse(value)
      : {};
    if (!openaiKey || stored.text) {
      return stored;
    }
    const { id, baseUrl, model } = getAiProvider('openai')!;
    return {
      ...stored,
      text: { provider: id, baseUrl, model: model!, key: openaiKey },
    };
  }

  private async decryptConnection(connection?: AiConnection) {
    if (!connection) {
      return undefined;
    }
    try {
      return {
        ...connection,
        // a service of the list has the address of now, not of when it was saved
        baseUrl:
          getAiProvider(connection.provider)?.baseUrl || connection.baseUrl,
        key: connection.key ? await this.decryptToken(connection.key) : '',
      };
    } catch (err) {
      // the secret of the server changed: the key has to be entered again
      console.error('The saved AI key could not be decrypted', err);
      return undefined;
    }
  }

  private async loadAiConnections(): Promise<AiConnections> {
    const { text, design, image } = await this.getStoredAiSettings();
    const connections = {
      text: await this.decryptConnection(text),
      design: await this.decryptConnection(design),
      image: await this.decryptConnection(image),
    };
    setAiConnections(connections);
    return connections;
  }

  // the keys never leave the server, only their last characters
  async getAiSettings() {
    const saved = await this.loadAiConnections();
    const text = getAiConnection();
    const design = getDesignConnection();
    const image = getImageConnection();
    const shown = (connection: AiConnection) => ({
      provider: connection.provider,
      baseUrl: connection.baseUrl,
      model: connection.model,
      ending: connection.key.slice(-4),
    });
    return {
      configured: !!text,
      source: saved.text ? 'settings' : text ? 'server' : null,
      text: text ? shown(text) : null,
      design: design ? shown(design) : null,
      // false: the designs follow the service of the texts
      ownDesign: !!saved.design,
      image: image ? shown(image) : null,
      // false: the pictures follow the service of the texts
      ownImage: !!saved.image,
      providers: AI_PROVIDERS.map((p) => ({
        id: p.id,
        label: p.label,
        keyUrl: p.keyUrl,
        billingUrl: p.billingUrl,
        note: p.note,
        model: p.model,
        needsAddress: !p.baseUrl,
        images: !!p.image,
        imageModel: p.image?.models[0],
      })),
    };
  }

  // What was entered in Settings. Without a key the one in use is kept, but
  // only for the service it belongs to.
  async getAiConnectionFrom(
    kind: keyof AiConnections,
    entered: {
      provider: string;
      baseUrl?: string;
      key?: string;
      model?: string;
    }
  ): Promise<AiConnection> {
    const provider = getAiProvider(entered.provider)!;
    const baseUrl =
      provider.baseUrl || (entered.baseUrl || '').replace(/\/+$/, '');
    const saved = await this.loadAiConnections();
    // all can use the same service with a key of their own
    const known = [
      saved[kind],
      saved.text,
      saved.design,
      saved.image,
      getAiConnection(),
      getImageConnection(),
    ].find(
      (p) =>
        p?.provider === provider.id &&
        (p.provider !== 'custom' || p.baseUrl === baseUrl)
    );
    return {
      provider: provider.id,
      baseUrl,
      key: entered.key || known?.key || '',
      model: entered.model || '',
    };
  }

  // null removes it: the texts use the key of the server again, the designs and
  // the pictures the service of the texts
  async saveAiConnection(
    kind: keyof AiConnections,
    connection: AiConnection | null
  ) {
    const stored = await this.getStoredAiSettings();
    await this._instanceSettingsRepository.setSetting(
      AI_SETTINGS_KEY,
      JSON.stringify({
        ...stored,
        [kind]: connection
          ? {
              ...connection,
              key: connection.key
                ? await this.encryptToken(connection.key)
                : '',
            }
          : undefined,
      })
    );
    return this.getAiSettings();
  }

  private async getStoredCanvaApp(): Promise<Partial<CanvaApp>> {
    try {
      return JSON.parse(
        (await this._instanceSettingsRepository.getSetting(
          CANVA_SETTINGS_KEY
        )) || '{}'
      );
    } catch {
      return {};
    }
  }

  // undefined: not set up, Canva is hidden for everyone but the instance admin
  async getCanvaApp(): Promise<CanvaApp | undefined> {
    const { clientId, clientSecret } = await this.getStoredCanvaApp();
    if (!clientId || !clientSecret) {
      return undefined;
    }
    try {
      return { clientId, clientSecret: await this.decryptToken(clientSecret) };
    } catch (err) {
      // the secret of the server changed: it has to be entered again
      console.error('The saved Canva secret could not be decrypted', err);
      return undefined;
    }
  }

  // null removes it
  async saveCanvaApp(app: CanvaApp | null) {
    await this._instanceSettingsRepository.setSetting(
      CANVA_SETTINGS_KEY,
      JSON.stringify(
        app
          ? {
              clientId: app.clientId,
              clientSecret: await this.encryptToken(app.clientSecret),
            }
          : {}
      )
    );
  }

  // also for the Canva tokens of the members
  decryptToken(token: string) {
    if (token.startsWith(FIXED_ENCRYPTION_PREFIX)) {
      return AuthService.fixedDecryption(
        token.slice(FIXED_ENCRYPTION_PREFIX.length)
      );
    }

    return this._encryptionService.decrypt(token);
  }

  async encryptToken(token: string) {
    if (this._encryptionService.canEncrypt()) {
      return this._encryptionService.encrypt(token);
    }

    return FIXED_ENCRYPTION_PREFIX + AuthService.fixedEncryption(token);
  }
}
