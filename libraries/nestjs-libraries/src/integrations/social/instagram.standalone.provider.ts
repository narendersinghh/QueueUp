import {
  AuthTokenDetails,
  AutomationComment,
  AutomationEvent,
  AutomationWebhookRequest,
  PostDetails,
  PostResponse,
  SocialProvider,
} from '@gitroom/nestjs-libraries/integrations/social/social.integrations.interface';
import { makeSecureId } from '@gitroom/nestjs-libraries/services/make.secure.id';
import dayjs from 'dayjs';
import {
  SocialAbstract,
  ValidityMedia,
} from '@gitroom/nestjs-libraries/integrations/social.abstract';
import { InstagramDto } from '@gitroom/nestjs-libraries/dtos/posts/providers-settings/instagram.dto';
import { InstagramProvider } from '@gitroom/nestjs-libraries/integrations/social/instagram.provider';
import { META_GRAPH_API_VERSION } from '@gitroom/nestjs-libraries/integrations/social/facebook.provider';
import { Integration } from '@prisma/client';
import { Rules } from '@gitroom/nestjs-libraries/chat/rules.description.decorator';
import { AutomationAction } from '@gitroom/nestjs-libraries/integrations/automation.decorator';
import { DashboardFunction } from '@gitroom/nestjs-libraries/integrations/dashboard.function.decorator';

const instagramProvider = new InstagramProvider();

// Instagram Login (instagram.com/oauth, INSTAGRAM_APP_ID) is not offered to
// new Meta apps: they connect these accounts with Meta's Unified Login, a
// Facebook Login for Business configuration (INSTAGRAM_CONFIG_ID) that gives
// a business system-user token used on graph.facebook.com. Channels connected
// with Instagram Login before keep their tokens, which start with IG.
export const instagramGraphHost = (token: string) =>
  token.startsWith('IG') ? 'graph.instagram.com' : 'graph.facebook.com';

// the configuration lists the permissions, these are needed to publish
const UNIFIED_LOGIN_SCOPES = ['instagram_basic', 'instagram_content_publish'];
// stored under the names of the same permissions in Instagram Login, which
// older channels of this tile use. The comment and message permissions keep
// their own names: automations (which need them) are not offered on Unified
// Login channels until their webhook subscription is confirmed with Meta
const UNIFIED_SCOPE_NAMES: Record<string, string> = {
  instagram_basic: 'instagram_business_basic',
  instagram_content_publish: 'instagram_business_content_publish',
  instagram_manage_insights: 'instagram_business_manage_insights',
};

@Rules(
  [
    "Instagram should have at least one attachment, if it's a story, it can have only one picture.",
    'If the content of the post (text, pictures or video) was made with AI, ask the user if they want to mark it as AI, and set made_with_ai to true only when they say yes.',
  ].join(' ')
)
export class InstagramStandaloneProvider
  extends SocialAbstract
  implements SocialProvider
{
  identifier = 'instagram-standalone';
  // a Business or Creator account connects by itself, without a Facebook
  // Page, through Meta's Unified Login
  name = 'Instagram\n(without Facebook Page)';
  toolTip =
    'Business or Creator Instagram account, logs in with Meta. No Facebook Page needed';
  requiredEnv = ['FACEBOOK_APP_ID', 'FACEBOOK_APP_SECRET', 'INSTAGRAM_CONFIG_ID'];
  testPostSettings = { post_type: 'post' };
  // one Instagram webhook callback per Meta app, for both logins
  automationWebhookGroup = 'instagram';
  // one login can grant several accounts: the person picks one
  isBetweenSteps = true;
  refreshCron = true;
  scopes = [
    'instagram_business_basic',
    'instagram_business_content_publish',
    'instagram_business_manage_comments',
    'instagram_business_manage_insights',
  ];
  // automations: private replies to comments
  optionalScopes = ['instagram_business_manage_messages'];
  override maxConcurrentJob = 200; // Instagram standalone has stricter limits
  dto = InstagramDto;

  editor = 'normal' as const;
  maxLength() {
    return 2200;
  }

  checkContent(posts: string[], settings: any): string | true {
    return instagramProvider.checkContent(posts, settings);
  }

  override async checkValidity(
    [firstPost]: Array<ValidityMedia[]>,
    settings: any
  ): Promise<string | true> {
    if (!firstPost?.length) {
      return 'Should have at least one media';
    }
    if (firstPost.length > 20) {
      return 'Instagram carousel only supports up to 20 media attachments';
    }
    if (this.assetBoolean(settings?.is_trial_reel)) {
      if ((firstPost?.length ?? 0) > 1) {
        return 'Trial Reels can only have one video';
      }
      const hasVideo = firstPost?.some(
        (f) => (f?.path?.indexOf?.('mp4') ?? -1) > -1
      );
      if (!hasVideo) {
        return 'Trial Reels must be a video';
      }
    }
    if (firstPost?.some((f) => (f?.alt?.length ?? 0) > 1000)) {
      return 'Instagram alt text can be up to 1000 characters';
    }
    if (settings?.user_tags?.length && settings?.post_type !== 'story') {
      if (!firstPost.some((f) => (f?.path?.indexOf?.('mp4') ?? -1) === -1)) {
        return 'Instagram can only tag people in photos';
      }
    }
    return true;
  }

  public override handleErrors(
    body: string,
    status: number
  ):
    | {
        type: 'refresh-token' | 'bad-body' | 'retry' | 'disconnect';
        value: string;
      }
    | undefined {
    return instagramProvider.handleErrors(body, status);
  }

  async refreshToken(refresh_token: string): Promise<AuthTokenDetails> {
    if (instagramGraphHost(refresh_token) === 'graph.facebook.com') {
      return this.refreshUnifiedLogin(refresh_token);
    }

    const { access_token } = await (
      await fetch(
        `https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${refresh_token}`
      )
    ).json();

    const {
      user_id,
      name,
      username,
      profile_picture_url = '',
    } = await (
      await fetch(
        `https://graph.instagram.com/${META_GRAPH_API_VERSION}/me?fields=user_id,username,name,profile_picture_url&access_token=${access_token}`
      )
    ).json();

    return {
      id: user_id,
      name,
      accessToken: access_token,
      refreshToken: access_token,
      expiresIn: dayjs().add(58, 'days').unix() - dayjs().unix(),
      picture: profile_picture_url || '',
      username,
    };
  }

  callbackUrl() {
    return `${
      process?.env.FRONTEND_URL?.indexOf('https') == -1
        ? `https://redirectmeto.com/${process?.env.FRONTEND_URL}`
        : `${process?.env.FRONTEND_URL}`
    }/integrations/social/instagram-standalone`;
  }

  // the configuration replaces the scopes: no scope parameter
  async generateAuthUrl() {
    const state = makeSecureId(6);
    return {
      url:
        `https://www.facebook.com/${META_GRAPH_API_VERSION}/dialog/oauth` +
        `?client_id=${process.env.FACEBOOK_APP_ID}` +
        `&redirect_uri=${encodeURIComponent(this.callbackUrl())}` +
        `&response_type=code` +
        `&config_id=${process.env.INSTAGRAM_CONFIG_ID}` +
        `&override_default_response_type=true` +
        `&state=${state}`,
      codeVerifier: makeSecureId(10),
      state,
    };
  }

  private async graphJson(url: string) {
    const body = await (await fetch(url)).json();
    if (body?.error) {
      throw new Error(body.error.message || 'Meta answered with an error');
    }
    return body;
  }

  // a system-user token: debug_token gives its permissions and expiry,
  // expires_at 0 is a token that does not expire
  private async debugUnifiedToken(accessToken: string) {
    const { data } = await this.graphJson(
      `https://graph.facebook.com/${META_GRAPH_API_VERSION}/debug_token` +
        `?input_token=${accessToken}` +
        `&access_token=${process.env.FACEBOOK_APP_ID}|${process.env.FACEBOOK_APP_SECRET}`
    );
    return data || {};
  }

  private unifiedExpiresIn(expiresAt?: number) {
    return expiresAt
      ? expiresAt - dayjs().unix()
      : dayjs().add(10, 'years').unix() - dayjs().unix();
  }

  private async refreshUnifiedLogin(token: string): Promise<AuthTokenDetails> {
    const [accessToken] = token.split('___');
    const data = await this.debugUnifiedToken(accessToken);
    if (!data.is_valid) {
      throw new Error('The Meta login of this channel is no longer valid');
    }

    return {
      id: '',
      name: '',
      picture: '',
      username: '',
      accessToken: `${accessToken}___${accessToken}`,
      refreshToken: accessToken,
      expiresIn: this.unifiedExpiresIn(data.expires_at),
    };
  }

  async authenticate(params: {
    code: string;
    codeVerifier: string;
    refresh: string;
  }) {
    const { access_token: accessToken } = await this.graphJson(
      `https://graph.facebook.com/${META_GRAPH_API_VERSION}/oauth/access_token` +
        `?client_id=${process.env.FACEBOOK_APP_ID}` +
        `&redirect_uri=${encodeURIComponent(this.callbackUrl())}` +
        `&client_secret=${process.env.FACEBOOK_APP_SECRET}` +
        `&code=${params.code}`
    );
    if (!accessToken) {
      throw new Error('Meta did not return an access token');
    }

    const data = await this.debugUnifiedToken(accessToken);
    this.checkScopes(UNIFIED_LOGIN_SCOPES, data.scopes || []);

    const { id, name } = await this.graphJson(
      `https://graph.facebook.com/${META_GRAPH_API_VERSION}/me?fields=id,name&access_token=${accessToken}`
    );

    // the business system user, replaced by the account picked next
    return {
      id: String(id || data.user_id),
      name: name || 'Instagram',
      accessToken,
      refreshToken: accessToken,
      expiresIn: this.unifiedExpiresIn(data.expires_at),
      picture: '',
      username: '',
      scopes: (data.scopes || []).map(
        (scope: string) => UNIFIED_SCOPE_NAMES[scope] || scope
      ),
    };
  }

  // the accounts the person shared in the Meta dialog. There is no Page:
  // the account id stands in for it so the picker keeps its shape
  @DashboardFunction()
  async pages(token: string) {
    const [accessToken] = token.split('___');
    const accounts: { id: string; username?: string }[] = [];
    const seen = new Set<string>();

    let next: string | undefined =
      `https://graph.facebook.com/${META_GRAPH_API_VERSION}/me/assigned_instagram_accounts` +
      `?fields=id,username&limit=100&access_token=${accessToken}`;
    while (next) {
      const response = await this.graphJson(next);
      for (const account of response.data || []) {
        if (account?.id && !seen.has(String(account.id))) {
          seen.add(String(account.id));
          accounts.push({ id: String(account.id), username: account.username });
        }
      }
      next = response.paging?.next;
    }

    return Promise.all(
      accounts.map(async (account) => {
        const info = await this.graphJson(
          `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${account.id}?fields=username,name,profile_picture_url&access_token=${accessToken}`
        ).catch(() => ({} as any));

        return {
          pageId: account.id,
          id: account.id,
          name: info.name || info.username || account.username || account.id,
          username: info.username || account.username || '',
          picture: { data: { url: info.profile_picture_url || '' } },
        };
      })
    );
  }

  // A reconnect (or a refresh of a picked channel) logs in as the business
  // system user again: the channel's account must be among the accounts
  // shared in the Meta dialog. Channels connected with Instagram Login
  // before move to Unified Login here
  async reConnect(
    id: string,
    requiredId: string,
    token: string
  ): Promise<Omit<AuthTokenDetails, 'refreshToken' | 'expiresIn'>> {
    // a refreshed Instagram Login token belongs to the account itself, there
    // is nothing to look up (only the token of the result is stored)
    if (instagramGraphHost(token) === 'graph.instagram.com') {
      return { id: String(requiredId), name: '', accessToken: token, picture: '', username: '' };
    }

    const accounts = await this.pages(token);
    if (!accounts.some((account) => account.id === String(requiredId))) {
      throw new Error(
        'This Instagram account was not shared with QueueUp in the Meta dialog, reconnect and select it'
      );
    }

    const information = await this.fetchPageInformation(token, {
      pageId: String(requiredId),
      id: String(requiredId),
    });

    return {
      id: information.id,
      name: information.name,
      accessToken: information.access_token,
      picture: information.picture,
      username: information.username,
    };
  }

  async fetchPageInformation(
    token: string,
    data: { pageId: string; id: string }
  ) {
    const [accessToken] = token.split('___');
    const { id, name, profile_picture_url, username } = await this.graphJson(
      `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${data.id}?fields=id,username,name,profile_picture_url&access_token=${accessToken}`
    );

    // no Page token here: the system-user token fills both parts of the
    // stored "pageToken___userToken"
    return {
      id: String(id),
      name: name || username,
      picture: profile_picture_url || '',
      access_token: `${accessToken}___${accessToken}`,
      username,
    };
  }

  async post(
    id: string,
    accessToken: string,
    postDetails: PostDetails<InstagramDto>[],
    integration: Integration
  ): Promise<PostResponse[]> {
    return instagramProvider.post(
      id,
      accessToken,
      postDetails,
      integration,
      instagramGraphHost(accessToken)
    );
  }

  async postPending(
    id: string,
    accessToken: string,
    postDetails: PostDetails<InstagramDto>[],
    integration: Integration
  ): Promise<PostResponse[]> {
    return instagramProvider.postPending(
      id,
      accessToken,
      postDetails,
      integration,
      instagramGraphHost(accessToken)
    );
  }

  // the graph domain travels inside pendingData, so these are pure delegations
  override async checkPostStatus(
    accessToken: string,
    pendingData: any,
    integration: Integration
  ) {
    return instagramProvider.checkPostStatus(
      accessToken,
      pendingData,
      integration
    );
  }

  override async finalizePost(
    accessToken: string,
    pendingData: any,
    integration: Integration
  ) {
    return instagramProvider.finalizePost(
      accessToken,
      pendingData,
      integration
    );
  }

  async comment(
    id: string,
    postId: string,
    lastCommentId: string | undefined,
    accessToken: string,
    postDetails: PostDetails<InstagramDto>[],
    integration: Integration
  ): Promise<PostResponse[]> {
    return instagramProvider.comment(
      id,
      postId,
      lastCommentId,
      accessToken,
      postDetails,
      integration,
      instagramGraphHost(accessToken)
    );
  }

  analyticsDays() {
    return [7, 30];
  }

  async analytics(id: string, accessToken: string, date: number, offset = 0) {
    return instagramProvider.analytics(
      id,
      accessToken,
      date,
      offset,
      instagramGraphHost(accessToken)
    );
  }

  async postAnalytics(
    integrationId: string,
    accessToken: string,
    postId: string,
    date: number,
    integration?: Integration
  ) {
    return instagramProvider.postAnalytics(
      integrationId,
      accessToken,
      postId,
      date,
      integration,
      instagramGraphHost(accessToken)
    );
  }

  async automationVerification(request: AutomationWebhookRequest) {
    // Instagram Login apps sign with their own secret, Unified Login
    // channels belong to the Facebook app
    return instagramProvider.automationVerification(
      request,
      process.env.INSTAGRAM_APP_SECRET || process.env.FACEBOOK_APP_SECRET
    );
  }

  automationEvents(payload: any): AutomationEvent[] {
    return instagramProvider.automationEvents(payload);
  }

  // Instagram Login channels only: a Unified Login token is the business
  // system user's, whose /me is not the Instagram account, so it can't
  // subscribe the account to the webhooks (automations aren't offered there)
  async subscribeToAutomations(integration: Integration) {
    if (instagramGraphHost(integration.token) !== 'graph.instagram.com') {
      return;
    }
    return instagramProvider.subscribeToAutomations(
      integration,
      'graph.instagram.com',
      ['comments', 'messages'],
      process.env.INSTAGRAM_APP_ID
    );
  }

  async automationCommentExists(
    integration: Integration,
    comment: AutomationComment
  ) {
    return instagramProvider.automationCommentExists(
      integration,
      comment,
      instagramGraphHost(integration.token)
    );
  }

  @AutomationAction({
    type: 'reply',
    title: 'Reply to the comment',
    description: 'A public reply under the comment',
    scopes: ['instagram_business_manage_comments'],
    maxLength: 2200,
    linksClickable: false,
  })
  async automationReply(
    integration: Integration,
    comment: AutomationComment,
    message: string
  ) {
    return instagramProvider.automationReply(
      integration,
      comment,
      message,
      instagramGraphHost(integration.token)
    );
  }

  @AutomationAction({
    type: 'dm',
    title: 'Send a DM',
    description: 'A private message to the person who commented',
    scopes: ['instagram_business_manage_messages'],
    maxLength: 1000,
    linksClickable: true,
  })
  async automationDm(
    integration: Integration,
    comment: AutomationComment,
    message: string
  ) {
    return instagramProvider.automationDm(
      integration,
      comment,
      message,
      instagramGraphHost(integration.token)
    );
  }
}
