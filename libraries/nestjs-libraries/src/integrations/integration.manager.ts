import 'reflect-metadata';

import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { XProvider } from '@gitroom/nestjs-libraries/integrations/social/x.provider';
import {
  AppUsage,
  SocialProvider,
} from '@gitroom/nestjs-libraries/integrations/social/social.integrations.interface';
import { LinkedinProvider } from '@gitroom/nestjs-libraries/integrations/social/linkedin.provider';
import { RedditProvider } from '@gitroom/nestjs-libraries/integrations/social/reddit.provider';
import { DevToProvider } from '@gitroom/nestjs-libraries/integrations/social/dev.to.provider';
import { HashnodeProvider } from '@gitroom/nestjs-libraries/integrations/social/hashnode.provider';
import { MediumProvider } from '@gitroom/nestjs-libraries/integrations/social/medium.provider';
import { FacebookProvider } from '@gitroom/nestjs-libraries/integrations/social/facebook.provider';
import { InstagramProvider } from '@gitroom/nestjs-libraries/integrations/social/instagram.provider';
import { YoutubeProvider } from '@gitroom/nestjs-libraries/integrations/social/youtube.provider';
import { TiktokProvider } from '@gitroom/nestjs-libraries/integrations/social/tiktok.provider';
import { TiktokBusinessProvider } from '@gitroom/nestjs-libraries/integrations/social/tiktok.business.provider';
import { PinterestProvider } from '@gitroom/nestjs-libraries/integrations/social/pinterest.provider';
import { DribbbleProvider } from '@gitroom/nestjs-libraries/integrations/social/dribbble.provider';
import { LinkedinPageProvider } from '@gitroom/nestjs-libraries/integrations/social/linkedin.page.provider';
import { ThreadsProvider } from '@gitroom/nestjs-libraries/integrations/social/threads.provider';
import { DiscordProvider } from '@gitroom/nestjs-libraries/integrations/social/discord.provider';
import { SlackProvider } from '@gitroom/nestjs-libraries/integrations/social/slack.provider';
import { MastodonProvider } from '@gitroom/nestjs-libraries/integrations/social/mastodon.provider';
import { BlueskyProvider } from '@gitroom/nestjs-libraries/integrations/social/bluesky.provider';
import { LemmyProvider } from '@gitroom/nestjs-libraries/integrations/social/lemmy.provider';
import { InstagramStandaloneProvider } from '@gitroom/nestjs-libraries/integrations/social/instagram.standalone.provider';
import { FarcasterProvider } from '@gitroom/nestjs-libraries/integrations/social/farcaster.provider';
import { TelegramProvider } from '@gitroom/nestjs-libraries/integrations/social/telegram.provider';
import { NostrProvider } from '@gitroom/nestjs-libraries/integrations/social/nostr.provider';
import { VkProvider } from '@gitroom/nestjs-libraries/integrations/social/vk.provider';
import { WordpressProvider } from '@gitroom/nestjs-libraries/integrations/social/wordpress.provider';
import { ListmonkProvider } from '@gitroom/nestjs-libraries/integrations/social/listmonk.provider';
import { GmbProvider } from '@gitroom/nestjs-libraries/integrations/social/gmb.provider';
import { KickProvider } from '@gitroom/nestjs-libraries/integrations/social/kick.provider';
import { TwitchProvider } from '@gitroom/nestjs-libraries/integrations/social/twitch.provider';
import { SocialAbstract } from '@gitroom/nestjs-libraries/integrations/social.abstract';
import { AutomationActionParams } from '@gitroom/nestjs-libraries/integrations/automation.decorator';
import { MoltbookProvider } from '@gitroom/nestjs-libraries/integrations/social/moltbook.provider';
import { SkoolProvider } from '@gitroom/nestjs-libraries/integrations/social/skool.provider';
import { WhopProvider } from '@gitroom/nestjs-libraries/integrations/social/whop.provider';
import { MeweProvider } from '@gitroom/nestjs-libraries/integrations/social/mewe.provider';
import { TumblrProvider } from '@gitroom/nestjs-libraries/integrations/social/tumblr.provider';

export const socialIntegrationList: Array<SocialAbstract & SocialProvider> = [
  new XProvider(),
  new LinkedinProvider(),
  new LinkedinPageProvider(),
  new RedditProvider(),
  new InstagramProvider(),
  new InstagramStandaloneProvider(),
  new FacebookProvider(),
  new ThreadsProvider(),
  new YoutubeProvider(),
  new GmbProvider(),
  new TiktokProvider(),
  new TiktokBusinessProvider(),
  new PinterestProvider(),
  new DribbbleProvider(),
  new DiscordProvider(),
  new SlackProvider(),
  new KickProvider(),
  new TwitchProvider(),
  new MastodonProvider(),
  new BlueskyProvider(),
  new LemmyProvider(),
  new FarcasterProvider(),
  new TelegramProvider(),
  new NostrProvider(),
  new VkProvider(),
  new MediumProvider(),
  new DevToProvider(),
  new HashnodeProvider(),
  new WordpressProvider(),
  new ListmonkProvider(),
  new MoltbookProvider(),
  new WhopProvider(),
  new SkoolProvider(),
  new MeweProvider(),
  new TumblrProvider(),
  // new MastodonCustomProvider(),
];

@Injectable()
export class IntegrationManager {
  // Both are env-driven so cloud and self-hosted instances can differ:
  // HIDDEN_PROVIDERS ("tiktok,x") hides providers from the add-channel screen,
  // MIGRATE_PROVIDERS ("tiktok:tiktok-business") routes a reconnect of the old
  // provider through the new provider's OAuth and migrates the channel in
  // place, keeping its id, scheduled posts and settings.
  isHiddenProvider(identifier: string) {
    return (process.env.HIDDEN_PROVIDERS || '')
      .split(',')
      .map((p) => p.trim())
      .includes(identifier);
  }

  // Note: a target provider that implements `reConnect` is not supported - the
  // connect callback would run reConnect with the old app-scoped id before the
  // migration is attempted.
  getMigrationTarget(identifier: string): string | undefined {
    const [, target] =
      (process.env.MIGRATE_PROVIDERS || '')
        .split(',')
        .map((p) => p.trim().split(':'))
        .find(([from, to]) => from === identifier && !!to) || [];

    return target &&
      target !== identifier &&
      this.getAllowedSocialsIntegrations().includes(target)
      ? target
      : undefined;
  }

  // Reverse lookup of MIGRATE_PROVIDERS: the providers whose channels a fresh
  // connect of `identifier` should adopt instead of creating a duplicate.
  getMigrationSources(identifier: string): string[] {
    return (process.env.MIGRATE_PROVIDERS || '')
      .split(',')
      .map((p) => p.trim().split(':'))
      .filter(
        ([from, to]) =>
          to === identifier &&
          !!from &&
          from !== identifier &&
          this.getAllowedSocialsIntegrations().includes(from)
      )
      .map(([from]) => from);
  }

  async getAllIntegrations() {
    const linkable = this.getLinkableSocialsIntegrations();
    return {
      social: await Promise.all(
        socialIntegrationList
          .filter((p) => !this.isHiddenProvider(p.identifier))
          .map(async (p) => ({
            name: p.name,
            identifier: p.identifier,
            toolTip: p.toolTip,
            editor: p.editor,
            isExternal: !!p.externalUrl,
            isWeb3: !!p.isWeb3,
            isChromeExtension: !!p.isChromeExtension,
            // the server has the keys it needs (requiredEnv): the others
            // can't be connected, Settings > Setup check lists what is missing
            configured: this.isConfigured(p.identifier),
            // can be connected by the client with an invite link
            linkable: linkable.includes(p.identifier),
            analyticsDays: p.analyticsDays?.() || [],
            paidAnalytics: !!p.paidAnalytics,
            ...(p.extensionCookies
              ? { extensionCookies: p.extensionCookies }
              : {}),
            ...(p.customFields ? { customFields: await p.customFields() } : {}),
          }))
      ),
      article: [] as any[],
    };
  }

  getAllTools(): {
    [key: string]: {
      description: string;
      dataSchema: any;
      methodName: string;
    }[];
  } {
    return socialIntegrationList.reduce(
      (all, current) => ({
        ...all,
        [current.identifier]:
          Reflect.getMetadata('custom:tool', current.constructor.prototype) ||
          [],
      }),
      {}
    );
  }

  // POST /integrations/function runs a provider method by name with the
  // channel's token as its first argument, so only @Tool methods and the ones
  // marked @DashboardFunction may be run that way.
  isDashboardCallable(provider: SocialProvider, methodName: string) {
    if (typeof (provider as any)[methodName] !== 'function') {
      return false;
    }

    const isTool = this.getAllTools()[provider.identifier]?.some(
      (p) => p.methodName === methodName
    );

    return (
      isTool ||
      !!Reflect.getMetadata(
        'custom:dashboard_function',
        provider.constructor.prototype,
        methodName
      )
    );
  }

  getAllRulesDescription(): {
    [key: string]: string;
  } {
    return socialIntegrationList.reduce(
      (all, current) => ({
        ...all,
        [current.identifier]:
          Reflect.getMetadata(
            'custom:rules:description',
            current.constructor
          ) || '',
      }),
      {}
    );
  }

  getAllPlugs() {
    return socialIntegrationList
      .map((p) => {
        return {
          name: p.name,
          identifier: p.identifier,
          plugs: (
            Reflect.getMetadata('custom:plug', p.constructor.prototype) || []
          )
            .filter((f: any) => !f.disabled)
            .map((p: any) => ({
              ...p,
              fields: p.fields.map((c: any) => ({
                ...c,
                validation: c?.validation?.toString(),
              })),
            })),
        };
      })
      .filter((f) => f.plugs.length);
  }

  // The providers that can run automations and the actions each one has
  getAllAutomations(): {
    name: string;
    identifier: string;
    actions: (AutomationActionParams & { methodName: string })[];
  }[] {
    return socialIntegrationList
      .filter(
        (p) => !!p.automationEvents && !this.isHiddenProvider(p.identifier)
      )
      .map((p) => ({
        name: p.name,
        identifier: p.identifier,
        actions:
          Reflect.getMetadata('custom:automation', p.constructor.prototype) ||
          [],
      }))
      .filter((p) => p.actions.length);
  }

  getInternalPlugs(providerName: string) {
    const p = socialIntegrationList.find((p) => p.identifier === providerName)!;
    return {
      internalPlugs:
        (
          Reflect.getMetadata(
            'custom:internal_plug',
            p.constructor.prototype
          ) || []
        ).filter((f: any) => !f.disabled) || [],
    };
  }

  getAllowedSocialsIntegrations() {
    return socialIntegrationList.map((p) => p.identifier);
  }

  // Providers that connect with a plain redirect to the platform - nothing to
  // type or install first - so following a link is enough (the same ones the
  // invite links of the add-channel screen offer)
  getLinkableSocialsIntegrations() {
    return socialIntegrationList
      .filter(
        (p) =>
          !this.isHiddenProvider(p.identifier) &&
          this.connectsWithRedirect(p) &&
          this.isConfigured(p.identifier)
      )
      .map((p) => p.identifier);
  }

  // Providers whose channels never wait for a person when their stored login
  // date passes: refreshed in the background before it (refreshCron), or the
  // token does not expire on that date (noRefreshBeforeCall)
  getSelfRefreshingSocialsIntegrations() {
    return socialIntegrationList
      .filter((p) => !!p.refreshCron || !!p.noRefreshBeforeCall)
      .map((p) => p.identifier);
  }

  // Providers that can check a login without publishing (checkConnection) and
  // without being billed for it
  getConnectionCheckIdentifiers() {
    return socialIntegrationList
      .filter((p) => !!p.checkConnection && !p.connectionCheckCost)
      .map((p) => p.identifier);
  }

  // OAuth: the platform sends the person back to the callback URL
  private connectsWithRedirect(p: SocialProvider) {
    return (
      !p.externalUrl && !p.customFields && !p.isWeb3 && !p.isChromeExtension
    );
  }

  // The entries of the provider's requiredEnv that are not set, alternatives
  // joined with " or ". Names only, the values never leave the server
  getMissingEnv(identifier: string): string[] {
    return this.getEnvStatus(this.getSocialIntegration(identifier))
      .filter((p) => !p.set)
      .map((p) => p.names.join(' or '));
  }

  isConfigured(identifier: string) {
    return !this.getMissingEnv(identifier).length;
  }

  // Before an auth URL is built for a new channel: without its keys the
  // platform would get client_id=undefined and show the person an error page.
  // A reconnect of an existing channel is never refused: it was connected with
  // keys this server has (a fallback, like LinkedIn Page on the LinkedIn app).
  // The names of the missing keys are only in Settings > Setup check.
  checkConfigured(identifier: string, reconnect = false) {
    if (reconnect || this.isConfigured(identifier)) {
      return;
    }
    throw new HttpException(
      this.notConfiguredMessage(identifier),
      HttpStatus.BAD_REQUEST
    );
  }

  notConfiguredMessage(identifier: string) {
    return `${this.getSocialIntegration(identifier).name.replace(
      /\n/g,
      ' '
    )} is not set up on this server yet. Ask the instance admin to add its keys (Settings → Setup check).`;
  }

  private getEnvStatus(provider?: SocialProvider) {
    return (provider?.requiredEnv || []).map((entry) => {
      const names = Array.isArray(entry) ? entry : [entry];
      return { names, set: names.some((name) => !!process.env[name]?.trim()) };
    });
  }

  // Settings > Setup check (instance admin): per platform, which server keys
  // it needs and whether each is set, and the callback URL to register in the
  // platform's developer console. Booleans and env names only, never values
  getSetupCheck() {
    return socialIntegrationList.map((p) => {
      const env = this.getEnvStatus(p);
      const redirect = this.connectsWithRedirect(p);
      return {
        identifier: p.identifier,
        name: p.name.replace(/\n/g, ' '),
        // missing: a key is not set, extra: the keys are set but the platform
        // needs more than keys, none: people connect with their own
        // credentials, unknown: the provider doesn't declare its keys
        status: env.length
          ? env.every((e) => e.set)
            ? p.extraSetup?.length
              ? ('extra' as const)
              : ('ready' as const)
            : ('missing' as const)
          : redirect
          ? ('unknown' as const)
          : ('none' as const),
        env,
        extraSetup: p.extraSetup || [],
        optionalEnv: (p.optionalEnv || []).map((entry) => ({
          ...entry,
          set: !!process.env[entry.name]?.trim(),
        })),
        hidden: this.isHiddenProvider(p.identifier),
        ...(redirect
          ? {
              callbackUrl:
                p.callbackUrl?.() ||
                `${process.env.FRONTEND_URL}/integrations/social/${p.identifier}`,
            }
          : {}),
      };
    });
  }

  // The platforms that take the cost of a post from a prepaid balance
  getPrepaidProviders() {
    return socialIntegrationList.filter(
      (p) => p.prepaidCredits && this.isConfigured(p.identifier)
    );
  }

  // The platforms with a daily limit Setup check counts posts against
  getDailyQuotaProviders() {
    return socialIntegrationList
      .filter((p) => p.dailyPostQuota && this.isConfigured(p.identifier))
      .map((p) => p.identifier);
  }

  // Settings > Setup check: usage, credits and quotas of the configured
  // platforms. sent: posts sent per platform in the last 24 hours
  async getAppUsage(
    sent: Record<string, number>,
    // the usage of one platform, for the ones read with a channel's login
    read = (p: SocialProvider) => p.appUsage!()
  ) {
    const list = socialIntegrationList.filter(
      (p) =>
        (p.appUsage || p.dailyPostQuota) && this.isConfigured(p.identifier)
    );
    return Promise.all(
      list.map(async (p) => {
        const usage = p.appUsage
          ? await read(p).catch((): AppUsage[] => [])
          : [];
        if (p.dailyPostQuota) {
          const count = sent[p.identifier] || 0;
          const { limit, note } = p.dailyPostQuota;
          usage.push({
            label: 'Posts in the last 24 hours',
            value: `${count} of about ${limit}`,
            level:
              count >= limit ? 'danger' : count >= limit * 0.75 ? 'warning' : 'ok',
            note,
          });
        }
        return { identifier: p.identifier, usage };
      })
    );
  }

  getSocialIntegration(integration: string): SocialProvider {
    return socialIntegrationList.find((i) => i.identifier === integration)!;
  }
}
