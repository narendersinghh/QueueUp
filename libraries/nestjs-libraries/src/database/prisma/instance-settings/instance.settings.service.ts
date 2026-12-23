import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { User } from '@prisma/client';
import { InstanceSettingsRepository } from '@gitroom/nestjs-libraries/database/prisma/instance-settings/instance.settings.repository';
import { EncryptionService } from '@gitroom/nestjs-libraries/services/encryption.service';
import { AuthService } from '@gitroom/helpers/auth/auth.service';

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

export const AI_SETTINGS_KEY = 'ai';
const AI_KEY_INTERVAL = 60 * 1000;
// the key of the compose file, used when none is saved in Settings
const SERVER_OPENAI_API_KEY = process.env.OPENAI_API_KEY || '';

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

  // The key saved in Settings is put where every OpenAI client reads it. The
  // other processes (orchestrator) pick up a change within a minute.
  async onModuleInit() {
    const load = () =>
      this.loadAiKey().catch((err) => {
        console.error('Could not load the AI key:', err?.message);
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

    if (!user?.id || (await this._instanceSettingsRepository.hasInstanceAdmin())) {
      return false;
    }

    return this._instanceSettingsRepository.isSuperAdminOfOldestOrganization(
      user.id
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

  private async loadAiKey() {
    const value = await this._instanceSettingsRepository.getSetting(
      AI_SETTINGS_KEY
    );
    const { openaiKey } = value ? JSON.parse(value) : { openaiKey: '' };
    let saved = '';
    try {
      saved = openaiKey ? await this.decryptToken(openaiKey) : '';
    } catch (err) {
      // the secret of the server changed: the key has to be entered again
      console.error('The saved AI key could not be decrypted', err);
    }
    process.env.OPENAI_API_KEY = saved || SERVER_OPENAI_API_KEY;
    return !!saved;
  }

  // the key itself never leaves the server, only its last characters
  async getAiSettings() {
    const saved = await this.loadAiKey();
    const key = process.env.OPENAI_API_KEY || '';
    return {
      configured: !!key,
      source: saved ? 'settings' : key ? 'server' : null,
      ending: key.slice(-4),
    };
  }

  // null removes the saved key, the one of the server is used again
  async saveAiKey(key: string | null) {
    await this._instanceSettingsRepository.setSetting(
      AI_SETTINGS_KEY,
      JSON.stringify(key ? { openaiKey: await this.encryptToken(key) } : {})
    );
    return this.getAiSettings();
  }

  private decryptToken(token: string) {
    if (token.startsWith(FIXED_ENCRYPTION_PREFIX)) {
      return AuthService.fixedDecryption(
        token.slice(FIXED_ENCRYPTION_PREFIX.length)
      );
    }

    return this._encryptionService.decrypt(token);
  }

  private async encryptToken(token: string) {
    if (this._encryptionService.canEncrypt()) {
      return this._encryptionService.encrypt(token);
    }

    return FIXED_ENCRYPTION_PREFIX + AuthService.fixedEncryption(token);
  }
}
