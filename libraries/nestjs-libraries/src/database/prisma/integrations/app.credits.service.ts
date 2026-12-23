import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import dayjs from 'dayjs';
import { ioRedis } from '@gitroom/nestjs-libraries/redis/redis.service';
import { IntegrationManager } from '@gitroom/nestjs-libraries/integrations/integration.manager';
import { RefreshIntegrationService } from '@gitroom/nestjs-libraries/integrations/refresh.integration.service';
import {
  AppUsage,
  SocialProvider,
} from '@gitroom/nestjs-libraries/integrations/social/social.integrations.interface';
import { IntegrationService } from '@gitroom/nestjs-libraries/database/prisma/integrations/integration.service';
import {
  DEFAULT_CREDIT_LIMIT,
  InstanceSettingsService,
} from '@gitroom/nestjs-libraries/database/prisma/instance-settings/instance.settings.service';
import { NotificationService } from '@gitroom/nestjs-libraries/database/prisma/notifications/notification.service';

const CHECK_INTERVAL = 60 * 60 * 1000;
const HOUR = 60 * 60;
const CHECK_LOCK = 'app-credits:check';

// What this server's platform apps have left: the usage in Setup check, and
// the prepaid balances (X) people are warned about before they run out
@Injectable()
export class AppCreditsService implements OnModuleInit, OnModuleDestroy {
  private _checkTimer?: NodeJS.Timeout;
  // when an empty balance was read again, also throttles without redis
  private _readAgain = new Map<string, number>();

  constructor(
    private _integrationManager: IntegrationManager,
    private _integrationService: IntegrationService,
    private _refreshIntegrationService: RefreshIntegrationService,
    private _instanceSettingsService: InstanceSettingsService,
    private _notificationService: NotificationService
  ) {}

  onModuleInit() {
    this._checkTimer = setInterval(() => {
      this.checkBalances().catch((err) => {
        console.error('Could not check the credit balances:', err?.message);
      });
    }, CHECK_INTERVAL);
    this._checkTimer.unref();
  }

  onModuleDestroy() {
    if (this._checkTimer) {
      clearInterval(this._checkTimer);
    }
  }

  // Settings > Setup check: platform usage, credits and quotas of this server
  async getAppUsage() {
    const [sent, limits] = await Promise.all([
      this._integrationService.countSentPostsSince(
        this._integrationManager.getDailyQuotaProviders(),
        dayjs().subtract(24, 'hours').toDate()
      ),
      this._instanceSettingsService.getCreditLimits(),
    ]);
    const providers = await this._integrationManager.getAppUsage(sent, (p) =>
      this.readUsage(p)
    );

    return {
      providers: providers.map((p) => {
        const limit = limits[p.identifier] ?? DEFAULT_CREDIT_LIMIT;
        return {
          ...p,
          usage: p.usage.map((line) =>
            line.level === 'ok' && line.balance! < limit
              ? { ...line, level: 'warning' as const }
              : line
          ),
          ...(this._integrationManager.getSocialIntegration(p.identifier)
            .prepaidCredits
            ? { creditLimit: limit }
            : {}),
        };
      }),
    };
  }

  // Checked against the new limit within the hour, not the next day
  async setCreditLimit(identifier: string, limit: number) {
    await this._instanceSettingsService.setCreditLimit(identifier, limit);
    await ioRedis.del(CHECK_LOCK);
  }

  // Daily, every hour while a balance is low. On one instance only (redis lock)
  async checkBalances() {
    if (
      (await ioRedis.set(CHECK_LOCK, '1', 'EX', 24 * HOUR - 600, 'NX')) !== 'OK'
    ) {
      return;
    }

    const limits = await this._instanceSettingsService.getCreditLimits();
    let low = false;
    for (const provider of this._integrationManager.getPrepaidProviders()) {
      const { identifier } = provider;
      const usage = await this.readUsage(provider).catch((): AppUsage[] => []);
      const line = usage.find((p) => p.balance !== undefined);
      const key = `app-credits:told:${identifier}`;
      const told = await ioRedis.get(key);
      if (line?.balance === undefined) {
        // still low as far as we know, it is asked again in an hour
        low = low || !!told;
        continue;
      }
      const { balance, caveat } = line;

      const limit = limits[identifier] ?? DEFAULT_CREDIT_LIMIT;
      const state = balance <= 0 ? 'empty' : balance < limit ? 'low' : '';
      if (!state) {
        await ioRedis.del(key);
        continue;
      }

      low = true;
      // topped up a little after it was empty is no news
      if (
        state === told ||
        (state === 'low' && told) ||
        // kept for the next check when nobody could be told
        (await this.tellAdmins(provider, balance, limit, caveat))
      ) {
        await ioRedis.set(key, state);
      }
    }

    if (low) {
      await ioRedis.set(CHECK_LOCK, '1', 'EX', HOUR - 600);
    }
  }

  // The platforms whose balance was empty when it was last read. An old answer
  // is read again behind it, so a top-up is noticed
  async getEmptyBalances(): Promise<string[]> {
    const empty: string[] = [];
    for (const provider of this._integrationManager.getPrepaidProviders()) {
      const stored = await ioRedis.get(`app-credits:${provider.identifier}`);
      if (!stored || Number(stored) > 0) {
        continue;
      }
      empty.push(provider.identifier);
      if (
        Date.now() - (this._readAgain.get(provider.identifier) || 0) >
        5 * 60 * 1000
      ) {
        this._readAgain.set(provider.identifier, Date.now());
        this.readUsage(provider).catch(() => {});
      }
    }
    return empty;
  }

  private async readUsage(provider: SocialProvider): Promise<AppUsage[]> {
    const usage = await provider.appUsage!(
      provider.usageNeedsLogin?.() ? await this.getLogin(provider) : undefined
    );
    const balance = usage.find((p) => p.balance !== undefined)?.balance;
    if (balance !== undefined) {
      await ioRedis.set(
        `app-credits:${provider.identifier}`,
        String(balance),
        'EX',
        3 * 24 * HOUR
      );
    }
    return usage;
  }

  // a connected channel with a login that works now. Expired ones are renewed,
  // a channel is never marked to be reconnected because of it
  private async getLogin(provider: SocialProvider) {
    let renewals = 0;
    for (const {
      organizationId,
      id,
    } of await this._integrationService.getLatestLogins(provider.identifier)) {
      const channel = await this._integrationService.getIntegrationById(
        organizationId,
        id
      );
      if (!channel || provider.canReadUsage?.(channel) === false) {
        continue;
      }
      if (
        !channel.tokenExpiration ||
        dayjs(channel.tokenExpiration).isAfter(dayjs().add(1, 'minute'))
      ) {
        return channel;
      }

      const refreshed = await this._refreshIntegrationService
        .refresh(channel, '', true)
        .catch(() => false as const);
      if (refreshed && refreshed.accessToken) {
        return { ...channel, token: refreshed.accessToken };
      }
      if (++renewals === 2) {
        break;
      }
    }
    return undefined;
  }

  private async tellAdmins(
    provider: SocialProvider,
    balance: number,
    limit: number,
    caveat?: string
  ) {
    const [subject, message] =
      balance <= 0
        ? [
            `${provider.name} credits have run out`,
            `Posts to ${provider.name} fail until you add credits in its developer console.`,
          ]
        : [
            `${provider.name} credits are running low`,
            `$${balance.toFixed(
              2
            )} is left, below your limit of $${limit}. Add credits in the ${
              provider.name
            } developer console so posts keep going out.`,
          ];

    let told = 0;
    for (const {
      organizationId,
      user,
    } of await this._instanceSettingsService.getInstanceAdmins()) {
      await this._notificationService
        .notifyUsers(
          organizationId,
          [
            {
              id: user.id,
              email: user.email,
              // a problem, so it follows the choice for failures
              sendSuccessEmails: user.sendFailureEmails,
            },
          ],
          subject,
          `${subject}. ${message}${caveat ? ` ${caveat}.` : ''}`,
          `${process.env.FRONTEND_URL}/settings?tab=setup_check`
        )
        .then(() => told++)
        .catch((err) => {
          console.error('Could not send the credit warning:', err?.message);
        });
    }
    return told;
  }
}
