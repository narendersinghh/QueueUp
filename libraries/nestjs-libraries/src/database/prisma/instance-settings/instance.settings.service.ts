import { Injectable } from '@nestjs/common';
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
}

export const LEGAL_PAGES_KEY = 'legalPages';
export const DEFAULT_LEGAL_PAGES: LegalPages = {
  companyName: '',
  contactEmail: '',
};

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
export class InstanceSettingsService {
  constructor(
    private _instanceSettingsRepository: InstanceSettingsRepository,
    private _encryptionService: EncryptionService
  ) {}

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

    if (token.startsWith(FIXED_ENCRYPTION_PREFIX)) {
      return AuthService.fixedDecryption(
        token.slice(FIXED_ENCRYPTION_PREFIX.length)
      );
    }

    return this._encryptionService.decrypt(token);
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

  // public: shown to anyone on /legal/*, holds nothing secret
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
      })
    );
    return this.getLegalPages();
  }

  private async encryptToken(token: string) {
    if (this._encryptionService.canEncrypt()) {
      return this._encryptionService.encrypt(token);
    }

    return FIXED_ENCRYPTION_PREFIX + AuthService.fixedEncryption(token);
  }
}
