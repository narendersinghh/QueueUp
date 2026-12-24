import {
  forwardRef,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import { IntegrationRepository } from '@gitroom/nestjs-libraries/database/prisma/integrations/integration.repository';
import { IntegrationManager } from '@gitroom/nestjs-libraries/integrations/integration.manager';
import {
  AnalyticsData,
  SocialProvider,
} from '@gitroom/nestjs-libraries/integrations/social/social.integrations.interface';
import { Integration, Organization } from '@prisma/client';
import { NotificationService } from '@gitroom/nestjs-libraries/database/prisma/notifications/notification.service';
import dayjs from 'dayjs';
import { timer } from '@gitroom/helpers/utils/timer';
import { ioRedis } from '@gitroom/nestjs-libraries/redis/redis.service';
import { automationsEnabled } from '@gitroom/helpers/utils/automations.enabled';
import {
  BadBody,
  Disconnect,
  NotEnoughScopes,
  RefreshToken,
} from '@gitroom/nestjs-libraries/integrations/social.abstract';
import { IntegrationTimeDto } from '@gitroom/nestjs-libraries/dtos/integrations/integration.time.dto';
import { UploadFactory } from '@gitroom/nestjs-libraries/upload/upload.factory';
import { PlugDto } from '@gitroom/nestjs-libraries/dtos/plugs/plug.dto';
import { difference, escape, groupBy, uniq } from 'lodash';
import utc from 'dayjs/plugin/utc';
import { AutopostRepository } from '@gitroom/nestjs-libraries/database/prisma/autopost/autopost.repository';
import { RefreshIntegrationService } from '@gitroom/nestjs-libraries/integrations/refresh.integration.service';
import { TemporalService } from 'nestjs-temporal-core';
import { randomBytes } from 'crypto';
import { ApplicationFailure } from '@temporalio/common';
import {
  EncryptionService,
  integrationEncryptedFields,
} from '@gitroom/nestjs-libraries/services/encryption.service';
import { ErrorLogService } from '@gitroom/nestjs-libraries/database/prisma/logs/error.log.service';

dayjs.extend(utc);

// a picked page in a failure message
const pageName = (page: any) =>
  String(page?.name || page?.username || page?.id || page?.page || 'A page');

// saved pages of a picker save: a single page answers { success } only
type SavedProviderPages = {
  success: boolean;
  saved?: number;
  failed?: string[];
};

// Why the numbers of a channel or a post could not be loaded
export type AnalyticsProblem = {
  message?: string; // in plain words, missing when the reason is unknown
  reconnect?: boolean; // the channel has to be reconnected
};

// The error log never keeps a token that is part of a platform's answer
const withoutTokens = (text?: string) =>
  (text || '').replace(
    /((?:token|secret|key)(?:=|"\s*:\s*")|Bearer\s+)[^&\s",}]+/gi,
    '$1***'
  );

@Injectable()
export class IntegrationService {
  private storage = UploadFactory.createStorage();
  // channels whose permissions were already looked up by this process, until
  // when: the channels list doesn't go to Redis for them on every load
  private _scopesChecked = new Map<string, number>();
  constructor(
    private _integrationRepository: IntegrationRepository,
    private _autopostsRepository: AutopostRepository,
    private _integrationManager: IntegrationManager,
    private _notificationService: NotificationService,
    @Inject(forwardRef(() => RefreshIntegrationService))
    private _refreshIntegrationService: RefreshIntegrationService,
    private _temporalService: TemporalService,
    private _encryptionService: EncryptionService,
    private _errorLogService: ErrorLogService
  ) {}

  async changeActiveCron(orgId: string) {
    const data = await this._autopostsRepository.getAutoposts(orgId);

    for (const item of data.filter((f) => f.active)) {
      try {
        await this._temporalService.terminateWorkflow(`autopost-${item.id}`);
      } catch (err) {}
    }

    return true;
  }

  getMentions(platform: string, q: string) {
    return this._integrationRepository.getMentions(platform, q);
  }

  insertMentions(
    platform: string,
    mentions: { name: string; username: string; image: string }[]
  ) {
    return this._integrationRepository.insertMentions(platform, mentions);
  }

  async setTimes(
    orgId: string,
    integrationId: string,
    times: IntegrationTimeDto
  ) {
    return this._integrationRepository.setTimes(orgId, integrationId, times);
  }

  updateProviderSettings(org: string, id: string, additionalSettings: string) {
    return this._integrationRepository.updateProviderSettings(
      org,
      id,
      additionalSettings
    );
  }

  checkPreviousConnections(org: string, id: string) {
    return this._integrationRepository.checkPreviousConnections(org, id);
  }

  async createOrUpdateIntegration(
    additionalSettings:
      | {
          title: string;
          description: string;
          type: 'checkbox' | 'text' | 'textarea';
          value: any;
          regex?: string;
        }[]
      | undefined,
    oneTimeToken: boolean,
    org: string,
    name: string,
    picture: string | undefined,
    type: 'article' | 'social',
    internalId: string,
    provider: string,
    token: string,
    refreshToken = '',
    expiresIn?: number,
    username?: string,
    isBetweenSteps = false,
    refresh?: string,
    timezone?: number,
    customInstanceDetails?: string,
    rootInternalId?: string,
    expectedRootInternalId?: string | null,
    refreshExpiresIn?: number
  ) {
    const uploadedPicture = picture
      ? picture?.indexOf('imagedelivery.net') > -1
        ? picture
        : await this.storage.uploadSimple(picture).catch((err) => {
            console.log('Failed to upload profile picture:', picture, err);
            return undefined;
          })
      : undefined;

    return this._integrationRepository.createOrUpdateIntegration(
      additionalSettings,
      oneTimeToken,
      org,
      name,
      uploadedPicture,
      type,
      internalId,
      provider,
      token,
      refreshToken,
      expiresIn,
      username,
      isBetweenSteps,
      refresh,
      timezone,
      customInstanceDetails,
      rootInternalId,
      expectedRootInternalId,
      refreshExpiresIn
    );
  }

  saveScopes(org: string, id: string, scopes: string[]) {
    return this._integrationRepository.saveScopes(org, id, scopes);
  }

  // Channels connected before their permissions were saved: the platform is
  // asked what their token has, in the background and once a day at most per
  // channel, so a channel that already has a permission is not asked to
  // reconnect for it. Only when a feature needs them (automations).
  async fillMissingScopes(
    org: string,
    integrations: Pick<
      Integration,
      'id' | 'scopes' | 'providerIdentifier' | 'disabled' | 'refreshNeeded'
    >[]
  ) {
    if (!automationsEnabled()) {
      return;
    }

    for (const integration of integrations) {
      if (
        integration.scopes ||
        integration.disabled ||
        integration.refreshNeeded ||
        !this._integrationManager.getSocialIntegration(
          integration.providerIdentifier
        )?.grantedScopes
      ) {
        continue;
      }

      const checkedUntil = this._scopesChecked.get(integration.id);
      if (checkedUntil) {
        if (checkedUntil > Date.now()) {
          continue;
        }
        this._scopesChecked.delete(integration.id);
      }

      try {
        if (
          !(await ioRedis.set(
            `fill_scopes:${integration.id}`,
            '1',
            'EX',
            86400,
            'NX'
          ))
        ) {
          // checked by this or another process in the last day
          this._scopesChecked.set(integration.id, Date.now() + 86400000);
          continue;
        }
        this._scopesChecked.set(integration.id, Date.now() + 86400000);

        const full = await this._integrationRepository.getIntegrationById(
          org,
          integration.id
        );
        if (!full || full.scopes || full.deletedAt) {
          continue;
        }

        const scopes = await this._integrationManager.getSocialIntegration(
          full.providerIdentifier
        ).grantedScopes!(full);
        if (scopes?.length) {
          await this._integrationRepository.fillScopes(org, full.id, scopes);
        }
      } catch (err) {
        /** tried again tomorrow **/
      }
    }
  }

  // The permissions a channel has: the ones it was connected with, or for
  // channels connected before they were saved, the required ones (a connect
  // without them fails)
  getGrantedScopes(integration: Pick<Integration, 'scopes' | 'providerIdentifier'>) {
    try {
      const scopes = JSON.parse(integration.scopes || 'null');
      if (Array.isArray(scopes)) {
        return scopes as string[];
      }
    } catch (err) {
      /** saved before **/
    }

    return (
      this._integrationManager.getSocialIntegration(
        integration.providerIdentifier
      )?.scopes || []
    );
  }

  // a client of this workspace (not deleted), or none
  async updateIntegrationGroup(org: string, id: string, group: string) {
    if (group && !(await this._integrationRepository.getCustomerById(org, group))) {
      throw new HttpException('Client not found', HttpStatus.BAD_REQUEST);
    }

    return this._integrationRepository.updateIntegrationGroup(org, id, group);
  }

  updateOnCustomerName(org: string, id: string, name: string) {
    return this._integrationRepository.updateOnCustomerName(org, id, name);
  }

  getIntegrationsList(org: string) {
    return this._integrationRepository.getIntegrationsList(org);
  }

  countSentPostsSince(providers: string[], since: Date) {
    return this._integrationRepository.countSentPostsSince(providers, since);
  }

  // Channels whose login may read something about the app, the ones that are
  // valid the longest first
  getLatestLogins(identifier: string) {
    return this._integrationRepository.getLatestLogins(identifier);
  }

  getChannelHealth(org: string, includeDeleted = false) {
    return this._integrationRepository.getChannelHealth(org, includeDeleted);
  }

  // Only for providers that cannot post without a selected page: the channel
  // is still in between steps, or its internalId still equals the account id
  // because a token refresh flipped inBetweenSteps off
  needsPageSelection(
    integration: Pick<
      Integration,
      'inBetweenSteps' | 'internalId' | 'rootInternalId'
    >,
    provider: SocialProvider
  ) {
    return (
      !!provider?.pageRequiredToPost &&
      (integration.inBetweenSteps ||
        (!!integration.rootInternalId &&
          integration.internalId === integration.rootInternalId &&
          !provider.isPageId?.(integration.internalId)))
    );
  }

  // A connect still waiting in the account / page picker after the login: the
  // channel is flagged in between steps, holds the login's own id (no page or
  // account was picked yet) and was created by that connect. A picked channel
  // whose refresh failed holds its page id, and an existing channel a new
  // connect went through again (same login id) was created long before its
  // last update: neither matches.
  private isPendingConnect(
    integration: Pick<
      Integration,
      | 'inBetweenSteps'
      | 'internalId'
      | 'rootInternalId'
      | 'providerIdentifier'
      | 'createdAt'
      | 'updatedAt'
    >
  ) {
    const provider = this._integrationManager.getSocialIntegration(
      integration.providerIdentifier
    );

    return (
      !!provider?.isBetweenSteps &&
      integration.inBetweenSteps === true &&
      !!integration.rootInternalId &&
      // a copy made for another page of the same pick (saveProviderPages)
      (integration.internalId === integration.rootInternalId ||
        integration.internalId.startsWith(
          `${integration.rootInternalId}_pick_`
        )) &&
      !provider.isPageId?.(integration.internalId) &&
      !!integration.createdAt &&
      !!integration.updatedAt &&
      dayjs(integration.updatedAt).diff(integration.createdAt, 'minute') <= 15
    );
  }

  // Connects left in the picker (the page was closed, the person never came
  // back) are only an error in the channels list: they can be finished for an
  // hour, then they are removed. Returns the list without them.
  async withoutAbandonedConnects<
    T extends Pick<
      Integration,
      | 'id'
      | 'inBetweenSteps'
      | 'internalId'
      | 'rootInternalId'
      | 'providerIdentifier'
      | 'createdAt'
      | 'updatedAt'
    >
  >(org: string, list: T[]) {
    const before = dayjs().subtract(1, 'hour');
    const removed: string[] = [];

    for (const integration of list) {
      if (
        !this.isPendingConnect(integration) ||
        dayjs(integration.updatedAt).isAfter(before)
      ) {
        continue;
      }

      // a client's invite link keeps the pick open for days
      if (
        await ioRedis
          .get(`connectLinkCustomer:${integration.id}`)
          .catch((): null => null)
      ) {
        continue;
      }

      // the list is shown either way, the next load tries again
      if (
        await this._integrationRepository
          .removePendingConnect(
            org,
            integration.id,
            integration.internalId,
            integration.updatedAt
          )
          .catch((): false => false)
      ) {
        removed.push(integration.id);
      }
    }

    return removed.length
      ? list.filter((p) => !removed.includes(p.id))
      : list;
  }

  // The picker was closed without picking a page or an account
  async cancelPendingConnect(org: string, id: string) {
    const integration = await this._integrationRepository.getIntegrationById(
      org,
      id
    );

    if (
      !integration ||
      integration.deletedAt ||
      !this.isPendingConnect(integration)
    ) {
      return { removed: false };
    }

    return {
      removed: await this._integrationRepository.removePendingConnect(
        org,
        id,
        integration.internalId,
        integration.updatedAt
      ),
    };
  }

  // Which of the accounts / pages offered by the picker are already channels
  // of the org (and which of those need it), picking one of them reconnects
  // that channel
  connectedInternalIds(
    org: string,
    providerIdentifier: string,
    internalIds: string[]
  ) {
    if (!internalIds.length) {
      return Promise.resolve(
        [] as { internalId: string; refreshNeeded: boolean }[]
      );
    }

    return this._integrationRepository.getConnectedInternalIds(
      org,
      providerIdentifier,
      internalIds
    );
  }

  getIntegrationForOrder(id: string, order: string, user: string, org: string) {
    return this._integrationRepository.getIntegrationForOrder(
      id,
      order,
      user,
      org
    );
  }

  updateCustomName(org: string, id: string, name: string) {
    return this._integrationRepository.updateCustomName(org, id, name);
  }

  updateNameAndUrl(id: string, name: string, url: string) {
    return this._integrationRepository.updateNameAndUrl(id, name, url);
  }

  getIntegrationById(org: string, id: string) {
    return this._integrationRepository.getIntegrationById(org, id);
  }

  getIntegrationByInternalId(org: string, internalId: string) {
    return this._integrationRepository.getIntegrationByInternalId(
      org,
      internalId
    );
  }

  async refreshToken(provider: SocialProvider, refresh: string) {
    try {
      const { refreshToken, accessToken, expiresIn, refreshExpiresIn } =
        await provider.refreshToken(refresh);

      if (!refreshToken || !accessToken || !expiresIn) {
        return false;
      }

      return { refreshToken, accessToken, expiresIn, refreshExpiresIn };
    } catch (e) {
      return false;
    }
  }

  async disconnectChannel(orgId: string, integration: Integration, err = '') {
    await this._integrationRepository.disconnectChannel(orgId, integration.id);
    await this.informAboutRefreshError(orgId, integration, err);
  }

  // A reconnect that came back from a different provider (MIGRATE_PROVIDERS):
  // match the disconnected channel by profile and move it to the new provider
  // in place, so scheduled posts, settings and customers survive. Throws the
  // same error as a mismatched reconnect when the migration is not configured
  // or the user connected a different account.
  async migrateIntegration(
    org: string,
    oldInternalId: string,
    newProvider: string,
    auth: { id: string; username: string }
  ) {
    const existing = await this._integrationRepository.getIntegrationByInternalId(
      org,
      oldInternalId
    );

    if (
      !existing ||
      this._integrationManager.getMigrationTarget(
        existing.providerIdentifier
      ) !== newProvider
    ) {
      throw new NotEnoughScopes(
        'Please refresh the channel that needs to be refreshed'
      );
    }

    const oldProvider = this._integrationManager.getSocialIntegration(
      existing.providerIdentifier
    );

    if (!oldProvider.migrationMatch(auth, existing)) {
      throw new NotEnoughScopes(
        `Please connect the same account (@${existing.profile}) that needs to be refreshed`
      );
    }

    if (
      await this._integrationRepository.getIntegrationByInternalId(org, auth.id)
    ) {
      throw new NotEnoughScopes(
        'This account is already connected as another channel, please delete one of them first'
      );
    }

    return this._integrationRepository.migrateIntegration(
      org,
      existing.id,
      auth.id,
      newProvider,
      existing.rootInternalId === existing.internalId
        ? auth.id
        : existing.rootInternalId
    );
  }

  // A fresh connect of a migration target (MIGRATE_PROVIDERS) for an account
  // the org already has on the source provider: adopt that channel instead of
  // creating a confusing duplicate - the channel is migrated in place exactly
  // like a reconnect, and the follow-up upsert stores the fresh tokens. A no-op
  // when nothing matches, so a genuinely new account still creates a channel.
  async migrateIntegrationOnConnect(
    org: string,
    newProvider: string,
    auth: { id: string; username: string }
  ) {
    const sources = this._integrationManager.getMigrationSources(newProvider);
    if (
      !sources.length ||
      this._integrationManager.getSocialIntegration(newProvider).isBetweenSteps
    ) {
      return;
    }

    // the account already exists on the new provider: the normal upsert
    // updates it, nothing to adopt
    if (
      await this._integrationRepository.getIntegrationByInternalId(org, auth.id)
    ) {
      return;
    }

    const existing = (
      await this._integrationRepository.getIntegrationsList(org)
    ).find(
      (p) =>
        sources.includes(p.providerIdentifier) &&
        this._integrationManager
          .getSocialIntegration(p.providerIdentifier)
          .migrationMatch(auth, p)
    );

    if (!existing) {
      return;
    }

    return this._integrationRepository.migrateIntegration(
      org,
      existing.id,
      auth.id,
      newProvider,
      existing.rootInternalId === existing.internalId
        ? auth.id
        : existing.rootInternalId
    );
  }

  async informAboutRefreshError(
    orgId: string,
    integration: Integration,
    err = ''
  ) {
    await this._notificationService.inAppNotification(
      orgId,
      `Could not refresh your ${integration.providerIdentifier} channel`,
      `Could not refresh your ${integration.providerIdentifier} channel ${err}. Please go back to the system and connect it again ${process.env.FRONTEND_URL}/launches`,
      true,
      false,
      'info'
    );
  }

  getChannelsToCheck(providers: string[], cursor?: string) {
    return this._integrationRepository.getChannelsToCheck(providers, cursor);
  }

  // the channels marked to be reconnected
  getMarkedChannels(providers: string[], cursor?: string) {
    return this._integrationRepository.getChannelsToCheck(
      providers,
      cursor,
      true
    );
  }

  async clearRefreshNeeded(org: string, id: string) {
    await this._integrationRepository.clearRefreshNeeded(org, id);

    // the background refresh stopped when the channel was marked
    const integration = await this._integrationRepository.getIntegrationById(
      org,
      id
    );
    const provider =
      integration &&
      this._integrationManager.getSocialIntegration(
        integration.providerIdentifier
      );
    if (provider) {
      await this._refreshIntegrationService
        .startRefreshWorkflow(org, id, provider)
        .catch(() => {});
    }
  }

  // The login of each channel: renews by itself (a refresh token, or the
  // provider refreshes in the background), or the date a person has to log
  // in again (null when the platform gives the login no end date)
  async loginExpiry(
    org: string,
    list: Pick<
      Integration,
      | 'id'
      | 'providerIdentifier'
      | 'tokenExpiration'
      | 'refreshTokenExpiration'
    >[]
  ) {
    const withRefreshToken = new Set(
      list.length
        ? await this._integrationRepository.getChannelsWithRefreshToken(
            org,
            list.map((p) => p.id)
          )
        : []
    );

    return new Map(
      list.map((p) => {
        const provider = this._integrationManager.getSocialIntegration(
          p.providerIdentifier
        );
        const renews = !!provider?.refreshCron || withRefreshToken.has(p.id);
        return [
          p.id,
          {
            loginRenews: renews,
            // renewing stops on this date, null when the platform gives none
            loginRenewsUntil:
              renews && p.refreshTokenExpiration
                ? p.refreshTokenExpiration.toISOString()
                : null,
            loginExpiresAt:
              !renews && !provider?.noRefreshBeforeCall && p.tokenExpiration
                ? p.tokenExpiration.toISOString()
                : null,
          },
        ] as const;
      })
    );
  }

  // Login expiry warnings (loginExpiryWarningWorkflow, once a day): one page of
  // organizations with channels that need a person to log in again: their
  // login expires in the next 7 days and nothing refreshes it. A disconnected
  // channel is already reported when it is flagged (informAboutRefreshError),
  // so it is not warned again here. Every channel is warned once
  // per login (redis), with an in-app notification and an email to the admins
  // per client. Never throws for one organization. Returns the next cursor,
  // or null when there are no more organizations.
  async sendLoginExpiryWarnings(cursor?: string) {
    const selfRefreshing =
      this._integrationManager.getSelfRefreshingSocialsIntegrations();
    const expiresBefore = dayjs().add(7, 'day').toDate();

    const organizations =
      await this._integrationRepository.getLoginExpiryOrganizations(
        selfRefreshing,
        expiresBefore,
        cursor
      );

    for (const orgId of organizations) {
      try {
        await this.sendLoginExpiryWarningsToOrg(
          orgId,
          selfRefreshing,
          expiresBefore
        );
      } catch (err) {
        console.error(
          `Could not send the login expiry warnings of organization ${orgId}:`,
          (err as Error)?.message || err
        );
      }
    }

    return organizations.length
      ? organizations[organizations.length - 1]
      : null;
  }

  private async sendLoginExpiryWarningsToOrg(
    orgId: string,
    selfRefreshing: string[],
    expiresBefore: Date
  ) {
    const channels = await this._integrationRepository.getLoginExpiryChannels(
      orgId,
      selfRefreshing,
      expiresBefore
    );
    if (!channels.length) {
      return;
    }

    // the date nothing renews the login anymore: the end of the refresh token
    // when there is one, else of the login itself
    const endOf = (channel: (typeof channels)[number]) =>
      channel.refreshTokenExpiration &&
      channel.refreshTokenExpiration.getTime() > Date.now()
        ? channel.refreshTokenExpiration
        : channel.tokenExpiration;
    // a reconnect stores a new expiration, so the next login is warned again
    // (the end of a refresh token is counted again with every renewal and moves
    // by seconds: its day)
    const keyOf = (channel: (typeof channels)[number]) => {
      const end = endOf(channel);
      return `login_expiry_warning:${channel.id}:${
        end && end === channel.refreshTokenExpiration
          ? dayjs.utc(end).format('YYYY-MM-DD')
          : end?.getTime() || 0
      }`;
    };
    const sent = await Promise.all(
      channels.map((channel) => ioRedis.get(keyOf(channel)))
    );
    const toWarn = channels.filter((_, index) => !sent[index]);

    const clients = groupBy(toWarn, (channel) =>
      channel.customer && !channel.customer.deletedAt ? channel.customer.id : ''
    );

    for (const [customerId, list] of Object.entries(clients)) {
      const clientName = customerId ? list[0].customer!.name : '';
      // there is no link that starts the reconnect of one channel: the
      // calendar of the client, where the channel's menu has "Reconnect channel"
      const link = `${process.env.FRONTEND_URL}/launches${
        customerId ? `?customer=${encodeURIComponent(customerId)}` : ''
      }`;

      const rows = list.map((channel) => ({
        name: channel.customName || channel.name,
        platform:
          this._integrationManager.getSocialIntegration(
            channel.providerIdentifier
          )?.name || channel.providerIdentifier,
        status: `login expires on ${dayjs
          .utc(endOf(channel))
          .format('MMM D, YYYY')} (UTC)`,
      }));

      const subject = clientName
        ? `${clientName}: ${list.length} channel${
            list.length > 1 ? 's' : ''
          } must be reconnected`
        : `${list.length} channel${
            list.length > 1 ? 's' : ''
          } must be reconnected`;

      const text = `${
        clientName ? `Client ${clientName}: ` : ''
      }log in again to keep these channels posting: ${rows
        .map((row) => `${row.platform} "${row.name}" (${row.status})`)
        .join(', ')}. Open ${link} and choose "Reconnect channel" in the menu of each channel.`;

      const html = `<p>${
        clientName ? `Client <strong>${escape(clientName)}</strong>: ` : ''
      }log in again to keep these channels posting.</p><ul>${rows
        .map(
          (row) =>
            `<li><strong>${escape(row.name)}</strong> (${escape(
              row.platform
            )}${
              clientName ? `, ${escape(clientName)}` : ''
            }): ${escape(row.status)} - <a href="${escape(
              link
            )}">reconnect</a></li>`
        )
        .join('')}</ul><p>On the page, open the menu of the channel and choose "Reconnect channel".</p>`;

      // without the in-app notification the warning is tried again tomorrow
      try {
        await this._notificationService.inAppNotification(
          orgId,
          subject,
          text,
          false
        );
      } catch (err) {
        console.error(
          `Could not add the login expiry notification of organization ${orgId}:`,
          (err as Error)?.message || err
        );
        continue;
      }

      try {
        await this._notificationService.sendEmailsToOrgAdmins(
          orgId,
          subject,
          html,
          'fail'
        );
      } catch (err) {
        console.error(
          `Could not email the login expiry warning of organization ${orgId}:`,
          (err as Error)?.message || err
        );
      }

      for (const channel of list) {
        // kept 45 days past the expiration, longer than a flagged channel is
        // looked at (30 days); a reconnect stores a new expiration anyway
        const ttl = Math.max(
          dayjs(endOf(channel) || undefined).diff(dayjs(), 'second'),
          0
        );
        await ioRedis
          .set(keyOf(channel), '1', 'EX', ttl + 86400 * 45)
          .catch((err) => {
            console.error(
              `Could not save the login expiry warning of channel ${channel.id}:`,
              err?.message || err
            );
          });
      }
    }
  }

  async refreshNeeded(org: string, id: string) {
    return this._integrationRepository.refreshNeeded(org, id);
  }

  async setBetweenRefreshSteps(id: string) {
    return this._integrationRepository.setBetweenRefreshSteps(id);
  }

  async refreshTokens() {
    const integrations = await this._integrationRepository.needsToBeRefreshed();
    for (const integration of integrations) {
      const provider = this._integrationManager.getSocialIntegration(
        integration.providerIdentifier
      );

      const data = await this.refreshToken(provider, integration.refreshToken!);

      if (!data) {
        const flagged = await this._integrationRepository.refreshNeeded(
          integration.organizationId,
          integration.id
        );
        if (flagged) {
          await this.informAboutRefreshError(
            integration.organizationId,
            integration
          );
        }
        continue;
      }

      const { refreshToken, accessToken, expiresIn, refreshExpiresIn } = data;

      await this.createOrUpdateIntegration(
        undefined,
        // a root that is a page id (older channels) names no login: other
        // organizations' channels of that page can belong to other logins
        !!provider.oneTimeToken &&
          !provider.isPageId?.(integration.rootInternalId || ''),
        integration.organizationId,
        integration.name,
        undefined,
        'social',
        integration.internalId,
        integration.providerIdentifier,
        accessToken,
        refreshToken,
        expiresIn,
        undefined,
        false,
        undefined,
        undefined,
        undefined,
        undefined,
        // stored only if no reconnect moved the channel meanwhile
        integration.rootInternalId,
        refreshExpiresIn
      );
    }
  }

  async disableChannel(org: string, id: string) {
    return this._integrationRepository.disableChannel(org, id);
  }

  async enableChannel(org: string, totalChannels: number, id: string) {
    const integrations = (
      await this._integrationRepository.getIntegrationsList(org)
    ).filter((f) => !f.disabled);
    if (
      !!process.env.STRIPE_PUBLISHABLE_KEY &&
      integrations.length >= totalChannels
    ) {
      throw new Error('You have reached the maximum number of channels');
    }

    return this._integrationRepository.enableChannel(org, id);
  }

  async getPostsForChannel(org: string, id: string) {
    return this._integrationRepository.getPostsForChannel(org, id);
  }

  async deleteChannel(org: string, id: string) {
    return this._integrationRepository.deleteChannel(org, id);
  }

  async disableIntegrations(org: string, totalChannels: number) {
    return this._integrationRepository.disableIntegrations(org, totalChannels);
  }

  async enableAllIntegrations(org: string) {
    return this._integrationRepository.enableAllIntegrations(org);
  }

  async checkForDeletedOnceAndUpdate(org: string, page: string) {
    return this._integrationRepository.checkForDeletedOnceAndUpdate(org, page);
  }

  // Several pages picked with one login ({ pages: [...] }, the picker's
  // multi-select): every page after the first gets its own copy of the
  // channel that waits for its page, made before the first page is saved on
  // the channel itself (saving replaces the login's token with the page's).
  // A page that can't be saved doesn't stop the others, its reason is returned.
  // newChannels: how many channels the plan still allows besides this one.
  private async saveProviderPages(
    org: string,
    id: string,
    data: { pages: any[] } & Record<string, unknown>,
    newChannels: number
  ): Promise<SavedProviderPages> {
    const { pages, ...rest } = data;
    const list = pages.filter((page) => page && typeof page === 'object');
    if (!list.length || list.length > 50) {
      throw new HttpException('Invalid request', HttpStatus.BAD_REQUEST);
    }

    if (list.length === 1) {
      return this.saveProviderPage(org, id, { ...rest, ...list[0] });
    }

    const getIntegration = await this._integrationRepository.getIntegrationById(
      org,
      id
    );
    const provider =
      getIntegration &&
      this._integrationManager.getSocialIntegration(
        getIntegration.providerIdentifier
      );
    if (
      !getIntegration ||
      !provider ||
      (!getIntegration.inBetweenSteps &&
        !this.needsPageSelection(getIntegration, provider))
    ) {
      throw new HttpException('Invalid request', HttpStatus.BAD_REQUEST);
    }

    // a connect link's client, for every page of the login
    const customerId = await ioRedis
      .get(`connectLinkCustomer:${id}`)
      .catch((): null => null);

    const failed: string[] = [];
    for (const [index, page] of list.slice(1).entries()) {
      if (index >= newChannels) {
        failed.push(
          `${pageName(page)}: your plan has no room for more channels`
        );
        continue;
      }
      const copy = await this._integrationRepository
        .copyPendingConnect(org, id)
        .catch((): null => null);
      if (!copy) {
        failed.push(`${pageName(page)}: the page could not be saved`);
        continue;
      }
      if (customerId) {
        await ioRedis
          .set(`connectLinkCustomer:${copy.id}`, customerId, 'EX', 3600)
          .catch(() => {});
      }
      try {
        await this.saveProviderPage(org, copy.id, { ...rest, ...page });
      } catch (err: any) {
        failed.push(
          `${pageName(page)}: ${err?.message || 'the page could not be saved'}`
        );
        await this._integrationRepository
          .discardPendingCopy(org, copy.id)
          .catch(() => {});
        await ioRedis.del(`connectLinkCustomer:${copy.id}`).catch(() => {});
      }
    }

    // the login's own row takes the first page: if it fails after copies
    // were saved, those stay and the failure is reported like the others
    try {
      await this.saveProviderPage(org, id, { ...rest, ...list[0] });
    } catch (err: any) {
      if (failed.length === list.length - 1) {
        throw err;
      }
      failed.push(
        `${pageName(list[0])}: ${err?.message || 'the page could not be saved'}`
      );
    }

    return {
      success: true,
      saved: list.length - failed.length,
      ...(failed.length ? { failed } : {}),
    };
  }

  async saveProviderPage(
    org: string,
    id: string,
    data: any,
    newChannels = 0
  ): Promise<SavedProviderPages> {
    if (Array.isArray(data?.pages)) {
      return this.saveProviderPages(org, id, data, newChannels);
    }

    const getIntegration = await this._integrationRepository.getIntegrationById(
      org,
      id
    );
    if (!getIntegration) {
      throw new HttpException('Integration not found', HttpStatus.NOT_FOUND);
    }
    const provider = this._integrationManager.getSocialIntegration(
      getIntegration.providerIdentifier
    );

    if (
      !getIntegration.inBetweenSteps &&
      !this.needsPageSelection(getIntegration, provider)
    ) {
      throw new HttpException('Invalid request', HttpStatus.BAD_REQUEST);
    }

    if (!provider.fetchPageInformation) {
      throw new HttpException(
        'Provider does not support page selection',
        HttpStatus.BAD_REQUEST
      );
    }

    const getIntegrationInformation = await provider.fetchPageInformation(
      getIntegration.token,
      data
    );

    await this.checkForDeletedOnceAndUpdate(
      org,
      String(getIntegrationInformation.id)
    );

    // The account is already a channel of another provider (the other login
    // of the same platform): updateIntegration only takes over a channel of
    // the same provider, the save would fail on the unique account id
    const connected =
      await this._integrationRepository.getIntegrationByInternalId(
        org,
        String(getIntegrationInformation.id)
      );
    if (
      connected &&
      connected.id !== id &&
      connected.providerIdentifier !== getIntegration.providerIdentifier
    ) {
      throw new HttpException(
        'This account is already connected as another channel, please delete one of them first',
        HttpStatus.BAD_REQUEST
      );
    }

    const saved = await this._integrationRepository.updateIntegration(
      id,
      {
        picture: getIntegrationInformation.picture,
        internalId: String(getIntegrationInformation.id),
        organizationId: org,
        name: getIntegrationInformation.name,
        inBetweenSteps: false,
        token: getIntegrationInformation.access_token,
        profile: getIntegrationInformation.username,
      },
      getIntegration
    );

    if (!saved) {
      throw new HttpException('Invalid request', HttpStatus.BAD_REQUEST);
    }

    // the channel came from a connect link made for a client, and the page may
    // have been saved on another (existing) channel
    const customerId = await ioRedis
      .get(`connectLinkCustomer:${id}`)
      .catch((): null => null);
    if (customerId) {
      await ioRedis.del(`connectLinkCustomer:${id}`).catch(() => {});
      await this.assignExistingCustomer(org, saved.id, customerId).catch(
        (err) => {
          console.log('Failed to add the channel to the client:', err);
        }
      );
    }

    return { success: true };
  }

  // Connect links (public API): the link opens a QueueUp page that explains what
  // connecting the channel means, and only from there the person is sent to
  // the platform. Like the invite links of the dashboard, only providers that
  // connect with a plain redirect can be linked.
  async createConnectLink(
    org: string,
    integration: string,
    redirectUrl?: string,
    options: {
      // the client (customer) the connected channel is added to
      customerId?: string;
      // seconds the link works, an hour unless the app asks for longer
      expiresIn?: number;
      // without a redirectUrl, send the person back to the link's own page,
      // that shows them the channel is connected
      returnToLink?: boolean;
    } = {}
  ) {
    if (
      !this._integrationManager
        .getAllowedSocialsIntegrations()
        .includes(integration) ||
      this._integrationManager.isHiddenProvider(integration)
    ) {
      throw new HttpException('Integration not allowed', HttpStatus.BAD_REQUEST);
    }

    this._integrationManager.checkConfigured(integration);

    if (
      !this._integrationManager
        .getLinkableSocialsIntegrations()
        .includes(integration)
    ) {
      throw new HttpException(
        'This integration cannot be connected with a link',
        HttpStatus.BAD_REQUEST
      );
    }

    const token = randomBytes(32).toString('hex');
    const url = `${process.env.FRONTEND_URL}/integrations/connect/${token}`;
    await ioRedis.set(
      `connectLink:${token}`,
      JSON.stringify({
        org,
        integration,
        redirectUrl: redirectUrl || (options.returnToLink ? url : undefined),
        // only an address given by the caller is named as an outside website
        redirectTo: redirectUrl
          ? this.connectLinkRedirectHost(redirectUrl)
          : undefined,
        ...(options.customerId ? { customerId: options.customerId } : {}),
      }),
      'EX',
      options.expiresIn || 3600
    );

    return { url };
  }

  // "Invite client to connect" of the dashboard: a connect link that works for
  // days instead of an hour, and adds the channel to one of the org's clients
  async createInviteConnectLink(
    org: string,
    integration: string,
    customerId?: string,
    expiresInDays = 7
  ) {
    if (
      customerId &&
      !(await this._integrationRepository.getCustomerById(org, customerId))
    ) {
      throw new HttpException('Client not found', HttpStatus.BAD_REQUEST);
    }

    const expiresIn = expiresInDays * 24 * 3600;
    const { url } = await this.createConnectLink(org, integration, undefined, {
      customerId,
      expiresIn,
      returnToLink: true,
    });

    return {
      url,
      expiresAt: dayjs().add(expiresIn, 'second').toISOString(),
    };
  }

  // A connect link made for a client: the channel it connected joins that
  // client. A channel that still has a page to pick keeps the client by its
  // id, the pick can save the page on another (existing) channel
  async assignConnectLinkCustomer(
    org: string,
    state: string,
    integrationId: string,
    betweenSteps: boolean
  ) {
    try {
      const customerId = await ioRedis.get(`customer:${state}`);
      if (!customerId) {
        return;
      }
      await ioRedis.del(`customer:${state}`);

      await this.assignExistingCustomer(org, integrationId, customerId);

      if (betweenSteps) {
        await ioRedis.set(
          `connectLinkCustomer:${integrationId}`,
          customerId,
          'EX',
          7 * 24 * 3600
        );
      }
    } catch (err) {
      // the channel is connected either way, it can be moved to the client
      // from the dashboard
      console.log('Failed to add the channel to the client:', err);
    }
  }

  // "Add channel" of the dashboard with a client picked: only a channel this
  // connect created joins that client, an existing channel connected again
  // keeps its own. A channel that still has a page to pick joins it now, the
  // pick keeps it on this channel, or saves the page on an existing channel
  // that keeps its client
  async assignAddChannelCustomer(
    org: string,
    state: string,
    integrationId: string,
    existing: Pick<
      Integration,
      | 'inBetweenSteps'
      | 'internalId'
      | 'rootInternalId'
      | 'providerIdentifier'
      | 'createdAt'
      | 'updatedAt'
    > | null
  ) {
    try {
      const customerId = await ioRedis.get(`addChannelCustomer:${state}`);
      if (!customerId) {
        return;
      }
      await ioRedis.del(`addChannelCustomer:${state}`);

      // a connect left in the picker earlier is the same new channel
      if (existing && !this.isPendingConnect(existing)) {
        return;
      }

      await this.assignExistingCustomer(org, integrationId, customerId);
    } catch (err) {
      // the channel is connected either way, it can be moved to the client
      // from the dashboard
      console.log('Failed to add the channel to the client:', err);
    }
  }

  private async assignExistingCustomer(
    org: string,
    integrationId: string,
    customerId: string
  ) {
    // the client may have been deleted since the link was made
    if (!(await this._integrationRepository.getCustomerById(org, customerId))) {
      return;
    }
    await this._integrationRepository.updateIntegrationGroup(
      org,
      integrationId,
      customerId
    );
  }

  // The browser is sent to this URL with the result added to its query string,
  // and the page shows its host: it has to be http(s), parse the way a browser
  // reads it and carry no fragment
  private connectLinkRedirectHost(redirectUrl: string) {
    try {
      const { protocol, host } = new URL(redirectUrl);
      if (
        ['http:', 'https:'].includes(protocol) &&
        !redirectUrl.includes('#')
      ) {
        return host;
      }
    } catch (err) {}

    throw new HttpException(
      'The redirect URL must be an http(s) URL without a fragment',
      HttpStatus.BAD_REQUEST
    );
  }

  private async loadConnectLink(token: string) {
    const link = JSON.parse(
      (await ioRedis.get(`connectLink:${token}`)) || 'null'
    ) as {
      org: string;
      integration: string;
      redirectUrl?: string;
      redirectTo?: string;
      customerId?: string;
    } | null;
    if (!link) {
      throw new HttpException(
        'This connection link expired, please ask for a new one',
        HttpStatus.NOT_FOUND
      );
    }
    return link;
  }

  // The organization the channel is added to, the controller checks its plan
  async getConnectLinkOrganization(token: string) {
    return (await this.loadConnectLink(token)).org;
  }

  // What the page shows: the platform, and where the person ends up afterwards
  async getConnectLink(token: string) {
    const { integration, redirectTo } = await this.loadConnectLink(token);
    const provider = this._integrationManager.getSocialIntegration(integration);
    return {
      identifier: provider.identifier,
      name: provider.name,
      ...(redirectTo ? { redirectTo } : {}),
    };
  }

  // The person agreed: from here it is the same flow as connecting from the
  // dashboard, the platform sends them back to /integrations/social/:provider.
  // The link stays valid until it expires, so they can come back and try again
  async startConnectLink(token: string) {
    const { org, integration, redirectUrl, customerId } =
      await this.loadConnectLink(token);
    const provider = this._integrationManager.getSocialIntegration(integration);
    // the keys can be removed after the link was sent
    this._integrationManager.checkConfigured(integration);

    try {
      const { codeVerifier, state, url } = await provider.generateAuthUrl();

      await ioRedis.set(`organization:${state}`, org, 'EX', 3600);
      await ioRedis.set(`login:${state}`, codeVerifier, 'EX', 3600);
      if (redirectUrl) {
        await ioRedis.set(`redirect:${state}`, redirectUrl, 'EX', 3600);
      }
      if (customerId) {
        await ioRedis.set(`customer:${state}`, customerId, 'EX', 3600);
      }

      return { url };
    } catch (err) {
      throw new HttpException(
        'Failed to generate auth URL',
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  async checkAnalytics(
    org: Organization,
    integration: string,
    date: string
  ): Promise<AnalyticsData[]> {
    return (await this.loadAnalytics(org, integration, date)).analytics;
  }

  // The numbers of a channel, and why there are none when the platform
  // refused. A refusal is never cached
  async loadAnalytics(
    org: Organization,
    integration: string,
    date: string,
    forceRefresh = false,
    offset = 0 // days to move the window back, for an earlier period
  ): Promise<{ analytics: AnalyticsData[]; problem?: AnalyticsProblem }> {
    // Days to load, missing or invalid on some public API calls (same default as the app)
    const days = Number(date) > 0 ? Number(date) : 7;
    const getIntegration = await this.getIntegrationById(org.id, integration);

    if (!getIntegration) {
      throw new Error('Invalid integration');
    }

    if (getIntegration.type !== 'social') {
      return { analytics: [] };
    }

    const integrationProvider = this._integrationManager.getSocialIntegration(
      getIntegration.providerIdentifier
    );

    // A deleted channel is neither refreshed nor called
    if (getIntegration.deletedAt) {
      return { analytics: [] };
    }

    if (
      (dayjs(getIntegration?.tokenExpiration).isBefore(dayjs()) &&
        !integrationProvider.noRefreshBeforeCall) ||
      forceRefresh
    ) {
      const data = await this._refreshIntegrationService.refresh(
        getIntegration
      );
      if (!data) {
        return { analytics: [], problem: { reconnect: true } };
      }

      const { accessToken } = data;

      if (accessToken) {
        getIntegration.token = accessToken;

        if (integrationProvider.refreshWait) {
          await timer(10000);
        }
      } else {
        await this.disconnectChannel(org.id, getIntegration);
        return { analytics: [], problem: { reconnect: true } };
      }
    }

    const window = `${org.id}:${integration}:${days}${
      offset ? `:${offset}` : ''
    }`;
    const getIntegrationData = await ioRedis.get(`integration:${window}`);
    if (getIntegrationData) {
      return { analytics: JSON.parse(getIntegrationData) };
    }

    if (integrationProvider.analytics) {
      try {
        const loadAnalytics = await integrationProvider.analytics(
          getIntegration.internalId,
          getIntegration.token,
          days,
          offset
        );

        // The same window one period earlier, for the comparison, when the
        // provider can load it, for the ranges the app offers and only when
        // there is something to compare. Otherwise no comparison.
        const previousAnalytics =
          !offset &&
          integrationProvider.analyticsPreviousPeriod &&
          loadAnalytics?.length &&
          integrationProvider.analyticsDays?.().includes(days)
            ? await integrationProvider
                .analytics(
                  getIntegration.internalId,
                  getIntegration.token,
                  // like the current window, which has today too
                  days + 1,
                  // daily values are cut to the exact days below, a day more
                  // makes sure that none is missing. Totals can't be cut
                  Math.max(
                    1,
                    this.previousOffset(loadAnalytics, days) -
                      (integrationProvider.analyticsPeriodTotals ? 0 : 1)
                  )
                )
                .catch((): AnalyticsData[] => [])
            : [];

        const analytics = this.withPeriodTotals(
          loadAnalytics,
          previousAnalytics,
          days
        );

        await ioRedis.set(
          `integration:${window}`,
          JSON.stringify(analytics),
          'EX',
          !process.env.NODE_ENV || process.env.NODE_ENV === 'development'
            ? 1
            : integrationProvider.analyticsCacheSeconds || 3600
        );
        if (integrationProvider.analyticsCacheSeconds) {
          await ioRedis.set(
            `integration-last:${window}`,
            JSON.stringify(analytics),
            'EX',
            86400 * 7
          );
        }
        return { analytics };
      } catch (e) {
        // Retry once with a refreshed token
        if (e instanceof RefreshToken && !forceRefresh) {
          return this.loadAnalytics(org, integration, date, true, offset);
        }
        const problem = this.analyticsProblem(org.id, getIntegration, e);
        // a platform with few calls a day (its limit is reached): the last
        // ones loaded
        if (integrationProvider.analyticsCacheSeconds) {
          const last = await ioRedis.get(`integration-last:${window}`);
          if (last) {
            return { analytics: JSON.parse(last) };
          }
        }
        return { analytics: [], problem };
      }
    }

    return { analytics: [] };
  }

  // A failed load of analytics: the reason goes to the error log, and to the
  // page when the platform (or its provider) worded it
  analyticsProblem(
    orgId: string,
    integration: Integration,
    err: any
  ): AnalyticsProblem {
    const known =
      err instanceof BadBody ||
      err instanceof RefreshToken ||
      err instanceof Disconnect ||
      err instanceof NotEnoughScopes;
    const reconnect =
      err instanceof RefreshToken ||
      err instanceof Disconnect ||
      err instanceof NotEnoughScopes;
    const message =
      known && err.message !== 'Unknown Error' ? err.message : undefined;

    this._errorLogService
      .record({
        source: 'integration',
        message: `Analytics: ${withoutTokens(
          err?.message || 'the platform refused without a reason'
        )}`,
        platform: integration.providerIdentifier,
        organizationId: orgId,
        extra: {
          integrationId: integration.id,
          channelName: integration.name,
          response: withoutTokens(err?.details?.[0]?.json),
        },
      })
      .catch(() => {});

    return {
      ...(message ? { message } : {}),
      ...(reconnect ? { reconnect: true } : {}),
    };
  }

  private isDaily(metric: AnalyticsData) {
    return metric.data?.length > 1 && !metric.notDaily;
  }

  // How far back the period before ends: right before the first day of the
  // current one, which is earlier when a platform is days late (YouTube)
  private previousOffset(analytics: AnalyticsData[], days: number) {
    return (
      Math.max(
        0,
        ...analytics
          .filter((metric) => this.isDaily(metric))
          .map((metric) =>
            dayjs().startOf('day').diff(dayjs(metric.data[0].date), 'day')
          )
      ) || days
    );
  }

  // Each metric's value for the whole period (the sum of its points, their
  // average or the latest one, as the provider says), and the same value one
  // period earlier when it was loaded
  withPeriodTotals(
    analytics: AnalyticsData[],
    previous: AnalyticsData[] = [],
    days = 0
  ): AnalyticsData[] {
    return (analytics || []).map((metric) => {
      const total = this.periodTotal(metric);
      const earlier = previous.find((p) => p.label === metric.label);

      // The same number of days, the ones right before: a platform that
      // reports days late returns fewer for the current period
      const daily = earlier && this.isDaily(metric);
      const first = dayjs(daily ? metric.data[0].date : undefined);
      const length = daily
        ? dayjs(metric.data[metric.data.length - 1].date).diff(first, 'day') + 1
        : days + 1;
      const to = first.subtract(daily ? 1 : length, 'day').format('YYYY-MM-DD');
      const from = dayjs(to)
        .subtract(length - 1, 'day')
        .format('YYYY-MM-DD');
      const before = days
        ? this.periodTotal(
            daily
              ? {
                  ...earlier,
                  data: earlier.data.filter(
                    (p) => p.date >= from && p.date <= to
                  ),
                }
              : earlier
          )
        : undefined;

      return {
        ...metric,
        ...(total !== undefined ? { total } : {}),
        ...(before !== undefined
          ? { previous: { total: before, from, to } }
          : {}),
      };
    });
  }

  private periodTotal(metric?: AnalyticsData): string | undefined {
    const values = (metric?.data || [])
      .map((point) => Number(point.total))
      .filter((point) => Number.isFinite(point));

    if (!metric || !values.length) {
      return undefined;
    }

    if (metric.aggregation === 'latest') {
      return String(values[values.length - 1]);
    }

    const sum = values.reduce((all, point) => all + point, 0);
    if (metric.average || metric.aggregation === 'average') {
      return String(Math.round((sum / values.length) * 100) / 100);
    }

    return String(sum);
  }

  customers(orgId: string) {
    return this._integrationRepository.customers(orgId);
  }

  async updateCustomerName(orgId: string, id: string, name: string) {
    const exists = await this._integrationRepository.getCustomerByName(
      orgId,
      name
    );
    if (exists && exists.id !== id) {
      throw new HttpException(
        'A group with this name already exists',
        HttpStatus.BAD_REQUEST
      );
    }
    return this._integrationRepository.updateCustomerName(orgId, id, name);
  }

  getPlugsByIntegrationId(org: string, integrationId: string) {
    return this._integrationRepository.getPlugsByIntegrationId(
      org,
      integrationId
    );
  }

  async processInternalPlug(
    data: {
      post: string;
      originalIntegration: string;
      integration: string;
      plugName: string;
      orgId: string;
      delay: number;
      information: any;
    },
    forceRefresh = false
  ): Promise<any> {
    const originalIntegration =
      await this._integrationRepository.getIntegrationById(
        data.orgId,
        data.originalIntegration
      );

    const getIntegration = await this._integrationRepository.getIntegrationById(
      data.orgId,
      data.integration
    );

    if (!getIntegration || !originalIntegration) {
      return;
    }

    const getAllInternalPlugs = this._integrationManager
      .getInternalPlugs(getIntegration.providerIdentifier)
      .internalPlugs.find((p: any) => p.identifier === data.plugName);

    if (!getAllInternalPlugs) {
      return;
    }

    const getSocialIntegration = this._integrationManager.getSocialIntegration(
      getIntegration.providerIdentifier
    );

    // @ts-ignore
    await getSocialIntegration?.[getAllInternalPlugs.methodName]?.(
      getIntegration,
      originalIntegration,
      data.post,
      data.information
    );

    return;
  }

  async processPlugs(data: {
    plugId: string;
    postId: string;
    delay: number;
    totalRuns: number;
    currentRun: number;
  }) {
    const getPlugById = await this._integrationRepository.getPlug(data.plugId);
    if (!getPlugById) {
      return true;
    }

    const integration = this._integrationManager.getSocialIntegration(
      getPlugById.integration.providerIdentifier
    );

    // @ts-ignore
    const process = await integration[getPlugById.plugFunction](
      getPlugById.integration,
      data.postId,
      JSON.parse(getPlugById.data).reduce((all: any, current: any) => {
        all[current.name] = current.value;
        return all;
      }, {})
    );

    if (process) {
      return true;
    }

    if (data.totalRuns === data.currentRun) {
      return true;
    }

    return false;
  }

  async createOrUpdatePlug(
    orgId: string,
    integrationId: string,
    body: PlugDto
  ) {
    const { activated } = await this._integrationRepository.createOrUpdatePlug(
      orgId,
      integrationId,
      body
    );

    return {
      activated,
    };
  }

  async changePlugActivation(orgId: string, plugId: string, status: boolean) {
    const { id, integrationId, plugFunction } =
      await this._integrationRepository.changePlugActivation(
        orgId,
        plugId,
        status
      );

    return { id };
  }

  async deletePlug(orgId: string, plugId: string) {
    const { count } = await this._integrationRepository.deletePlug(
      orgId,
      plugId
    );

    return { deleted: !!count };
  }

  async getPlugs(orgId: string, integrationId: string) {
    return this._integrationRepository.getPlugs(orgId, integrationId);
  }

  async loadExisingData(
    methodName: string,
    integrationId: string,
    id: string[]
  ) {
    const exisingData = await this._integrationRepository.loadExisingData(
      methodName,
      integrationId,
      id
    );
    const loadOnlyIds = exisingData.map((p) => p.value);
    return difference(id, loadOnlyIds);
  }

  // The tokens of a channel that came from a workflow. A workflow carries the
  // channel from one activity to the next, so an activity can get its tokens
  // encrypted (an activity handed them out that way) or plain (the workflow
  // started before the tokens were encrypted, or the install has no
  // encryption), and even one of each. Every activity that uses a token of a
  // channel it got from a workflow goes through here first; a plain token is
  // used as it is.
  async decryptTokens<T extends Partial<Integration>>(integration: T) {
    return integration
      ? this._encryptionService.decryptFields(
          integration,
          integrationEncryptedFields
        )
      : integration;
  }

  // One page of the encryptTokensWorkflow: encrypts the tokens that are still
  // stored plain. New tokens are already stored encrypted, this is for the
  // ones that were stored before the encryption.
  async encryptStoredTokens(afterId?: string) {
    if (!this._encryptionService.canEncrypt()) {
      // a configuration that has to change first, no retry will fix it
      throw ApplicationFailure.nonRetryable(
        'The encryption is off, set ENCRYPTION_PROVIDER and remove ENCRYPTION_READ_ONLY'
      );
    }

    const integrations = await this._integrationRepository.getPlainTokens(
      afterId
    );

    // A channel that cannot be encrypted is counted and skipped, it must not
    // stop all the channels after it
    let changed = 0;
    let failed = 0;
    for (const integration of integrations) {
      try {
        if (
          await this._integrationRepository.encryptStoredTokens(integration)
        ) {
          changed++;
        }
      } catch (err) {
        failed++;
        console.error(
          `Could not encrypt the stored tokens of integration ${integration.id}:`,
          (err as Error)?.message
        );
      }
    }

    return {
      changed,
      failed,
      lastId: integrations[integrations.length - 1]?.id,
    };
  }

  async findFreeDateTime(
    orgId: string,
    integrationsId?: string
  ): Promise<number[]> {
    const findTimes = await this._integrationRepository.getPostingTimes(
      orgId,
      integrationsId
    );
    return uniq(
      findTimes.reduce((all: any, current: any) => {
        return [
          ...all,
          ...JSON.parse(current.postingTimes).map(
            (p: { time: number }) => p.time
          ),
        ];
      }, [] as number[])
    );
  }
}
