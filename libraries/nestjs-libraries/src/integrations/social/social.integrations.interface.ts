import { Integration } from '@prisma/client';

// One line of a platform's usage in Setup check, level warns from 75% on
export interface AppUsage {
  label: string;
  value: string;
  level?: 'ok' | 'warning' | 'danger';
  note?: string;
  // what is left of a prepaid balance in USD, see prepaidCredits
  balance?: number;
  // why the balance may be another one
  caveat?: string;
}

export interface ClientInformation {
  client_id: string;
  client_secret: string;
  instanceUrl: string;
}
export interface IAuthenticator {
  authenticate(
    params: {
      code: string;
      codeVerifier: string;
      refresh?: string;
    },
    clientInformation?: ClientInformation
  ): Promise<AuthTokenDetails | string>;
  refreshToken(refreshToken: string): Promise<AuthTokenDetails>;
  reConnect?(
    id: string,
    requiredId: string,
    accessToken: string
  ): Promise<Omit<AuthTokenDetails, 'refreshToken' | 'expiresIn'>>;
  generateAuthUrl(
    clientInformation?: ClientInformation
  ): Promise<GenerateAuthUrlResponse>;
  analytics?(
    id: string,
    accessToken: string,
    date: number,
    offset?: number // Days to move the window back: offset = date loads the previous period
  ): Promise<AnalyticsData[]>;
  analyticsPreviousPeriod?: boolean; // analytics() honors `offset`, so the previous period is loaded for comparison
  paidAnalytics?: boolean; // The platform bills every read of its numbers: they are only loaded when someone asks for them
  analyticsPeriodTotals?: number; // analytics() gives some metrics as one total of the whole window instead of per day. The value is the longest window in days one call takes
  analyticsDays?(): number[]; // Date ranges (in days) analytics() supports, empty hides the channel analytics
  postAnalytics?(
    integrationId: string,
    accessToken: string,
    postId: string,
    fromDate: number,
    integration?: Integration
  ): Promise<AnalyticsData[]>;
  resolveReleaseId?(
    accessToken: string,
    releaseId: string,
    integration: Integration,
    settings: any,
    releaseURL: string
  ): Promise<
    | { postId: string; releaseURL: string }
    | { pending: true }
    | { unavailable: true }
    | undefined
  >; // Final id + URL to persist when the stored releaseId is still a publish id, pending when the platform has no final id yet, unavailable when the post will never get one, undefined when nothing to resolve
  releaseUrl?(
    accessToken: string,
    releaseId: string,
    integration: Integration
  ): Promise<string | undefined>; // URL of a post the user connected by hand
  changeNickname?(
    id: string,
    accessToken: string,
    name: string
  ): Promise<{ name: string }>;
  changeProfilePicture?(
    id: string,
    accessToken: string,
    url: string
  ): Promise<{ url: string }>;
  missing?(
    id: string,
    accessToken: string
  ): Promise<{ id: string; url: string }[]>;
}

export interface AnalyticsBreakdown {
  label: string; // The dimension, e.g. 'Content type'
  values: Array<{ label: string; total: string }>;
}

// reach: people who saw it, views: times it was seen, engagement: reactions,
// comments, shares, clicks (metrics of this kind are added up, so never give it
// to a metric that is part of another one), newFollowers / lostFollowers: the
// change per day, followers: how many there are now
export type AnalyticsKind =
  | 'reach'
  | 'views'
  | 'engagement'
  | 'newFollowers'
  | 'lostFollowers'
  | 'followers';

export interface AnalyticsData {
  label: string;
  data: Array<{ total: string; date: string }>;
  percentageChange: number;
  average?: boolean; // averaged instead of summed, and shown with a %
  ratio?: boolean; // The values are 0-1 ratios, shown as percentages
  unit?: 'seconds'; // The values are durations, shown as 20 s or 1 min 20 s
  notDaily?: boolean; // The points are not one per day (e.g. a start and an end value): the period total is shown, never charted
  aggregation?: 'sum' | 'average' | 'latest'; // How the daily points make the period value: sum (default), average (daily unique counts like reach) or latest (levels like total followers)
  kind?: AnalyticsKind; // What the metric is, for places that put platforms side by side (the client report). Left out for the others
  breakdowns?: AnalyticsBreakdown[]; // The metric split by a dimension (content type, reaction...), shown inside its card
  total?: string; // The period value, set by the analytics service from data and aggregation
  previous?: { total: string; from: string; to: string }; // The same metric over as many days right before, and which ones, when the provider loads it
}


export type GenerateAuthUrlResponse = {
  url: string;
  codeVerifier: string;
  state: string;
};

export type AuthTokenDetails = {
  id: string;
  name: string;
  error?: string;
  accessToken: string; // The obtained access token
  refreshToken?: string; // The refresh token, if applicable
  expiresIn?: number; // The duration in seconds for which the access token is valid
  refreshExpiresIn?: number; // Seconds until the refresh token itself ends, when the platform reports it
  picture?: string;
  username: string;
  scopes?: string[]; // The permissions the user granted, when the platform reports them
  additionalSettings?: {
    title: string;
    description: string;
    type: 'checkbox' | 'text' | 'textarea';
    value: any;
    regex?: string;
  }[];
};

export interface ISocialMediaIntegration {
  post(
    id: string,
    accessToken: string,
    postDetails: PostDetails[],
    integration: Integration
  ): Promise<PostResponse[]>; // Schedules a new post

  postPending?(
    id: string,
    accessToken: string,
    postDetails: PostDetails[],
    integration: Integration
  ): Promise<PostResponse[]>; // Like `post`, but may return a `pending` response the workflow resolves via checkPostStatus / finalizePost

  comment?(
    id: string,
    postId: string,
    lastCommentId: string | undefined,
    accessToken: string,
    postDetails: PostDetails[],
    integration: Integration
  ): Promise<PostResponse[]>; // Schedules a new post

  // Removes a published post from the platform (used by "Send test post" to
  // clean up after itself). Only for platforms that allow it with the scopes
  // the provider already requests. `postId` is the PostResponse postId.
  // Returns false when the platform did not delete it.
  deletePost?(
    id: string,
    accessToken: string,
    postId: string,
    integration: Integration
  ): Promise<boolean>;
}

export type PostResponse = {
  id: string; // The db internal id of the post
  postId: string; // The ID of the scheduled post returned by the platform
  releaseURL: string; // The URL of the post on the platform
  status: string; // Status of the operation or initial post status, 'pending' means the workflow must poll checkPostStatus
  pendingData?: any; // Opaque provider state used by checkPostStatus / finalizePost, never inspected by generic code
};

// Returned by checkPostStatus / finalizePost:
// 'pending' - the platform is still processing, poll again later
// 'ready' - processing is done, the workflow must call finalizePost to run the remaining mutations
// 'completed' - the post is fully published
//
// Contract: once finalizePost's mutations have actually gone through on the
// platform, checkPostStatus must return 'completed' - never 'ready' again -
// otherwise a finalizePost retry after an unknown-outcome failure would re-run
// the mutations and duplicate the post. The only exception: when finalizePost's
// mutation is idempotent (like setting a thumbnail), returning 'ready' again is
// allowed, since re-running it cannot duplicate anything.
export type PendingCheckResponse =
  | { status: 'pending'; pendingData: any }
  | { status: 'ready'; pendingData: any }
  | { status: 'completed'; postId: string; releaseURL: string };

export type PostDetails<T = any> = {
  id: string;
  message: string;
  settings: T;
  media?: MediaContent[];
  poll?: PollDetails;
};

export type PollDetails = {
  options: string[]; // Array of poll options
  duration: number; // Duration in hours for which the poll will be active
};

export type MediaContent = {
  type: 'image' | 'video'; // Type of the media content
  path: string;
  alt?: string;
  thumbnail?: string;
  thumbnailTimestamp?: number;
};

export type FetchPageInformationResult = {
  id: string;
  name: string;
  access_token: string;
  picture: string;
  username: string;
};

export interface SocialProvider
  extends IAuthenticator,
    ISocialMediaIntegration {
  identifier: string;
  refreshWait?: boolean;
  // A token rejected by finalizePost means its mutation did not run (it makes
  // one mutating call): the post activity then refreshes the token and repeats
  // finalizePost itself. Without it the workflow refreshes and goes back to
  // checkPostStatus, which for an arm -> confirm -> publish provider finds the
  // confirmed attempt and stops with a false "may have already published".
  // Never set it when finalizePost can throw RefreshToken after a mutation
  // that cannot be repeated.
  refreshRepeat?: boolean;
  convertToJPEG?: boolean;
  documents?: boolean; // posts can carry a PDF, every other platform refuses one
  stripLinks?: () => boolean;
  refreshCron?: boolean;
  // The token is never refreshed before an analytics / missing call: it
  // cannot be refreshed and does not expire on its stored expiration date,
  // or those calls don't use it
  noRefreshBeforeCall?: boolean;
  refreshErrorMessage?(err: any): string | undefined;
  dto?: any;
  maxLength: (additionalSettings?: any, settings?: any) => number;
  checkValidity(
    posts: Array<{ path: string; thumbnail?: string; alt?: string }[]>,
    settings: any,
    additionalSettings: any[]
  ): Promise<string | true>;
  // Optional rules on the text of a post before it is scheduled: `posts` is
  // the plain text of the post followed by each comment. Returns `true` when
  // valid, or an error message.
  checkContent?(posts: string[], settings: any): string | true;
  checkPostStatus(
    accessToken: string,
    pendingData: any,
    integration: Integration
  ): Promise<PendingCheckResponse>;
  migrationMatch(
    auth: Pick<AuthTokenDetails, 'id' | 'username'>,
    integration: Omit<Integration, 'token' | 'refreshToken'>
  ): boolean;
  finalizePost(
    accessToken: string,
    pendingData: any,
    integration: Integration
  ): Promise<PendingCheckResponse>;
  isWeb3?: boolean;
  isChromeExtension?: boolean;
  extensionCookies?: { name: string; domain: string }[];
  editor: 'none' | 'normal' | 'markdown' | 'html';
  inlineImages?: (settings?: any) => boolean;
  customFields?: () => Promise<
    {
      key: string;
      label: string;
      defaultValue?: string;
      validation: string;
      type: 'text' | 'password';
      hint?: string;
    }[]
  >;
  name: string;
  toolTip?: string;
  // The server settings (env var names, never values) a new connection
  // needs, like the platform app's client id and secret. An entry that is a
  // list is met when any one of its names is set (a dedicated app with a
  // fallback). While one is missing the provider can't be connected, and
  // Settings > Setup check lists it. Without it nothing is checked
  requiredEnv?: Array<string | string[]>;
  // The redirect URL to register in the platform's developer console, when
  // it isn't <FRONTEND_URL>/integrations/social/<identifier>
  callbackUrl?(): string;
  // "Check connection" and the daily connection check: a cheap read of the
  // channel's own account or page that publishes nothing, made with the
  // provider's fetch so a refused login throws RefreshToken (or Disconnect)
  // like a post would. It runs for every channel every day: no paid calls
  // (see connectionCheckCost), at most a unit of a daily quota (YouTube)
  checkConnection?(integration: Integration): Promise<void>;
  // The platform bills every check: it only runs when someone clicks "Check
  // connection", which shows this text, never by itself
  connectionCheckCost?: string;
  // The post settings a plain "Send test post" uses, the defaults the editor
  // would fill in (e.g. a post type). Without it the test post has none
  testPostSettings?: Record<string, unknown>;
  // Every post needs a video: the test post uploads the app's short sample
  // video (test-post.mp4) instead of a picked image
  testPostVideo?: boolean;
  // What "Send test post" does or costs on this platform, shown before it is
  // sent
  testPostNote?: string;
  // Steps outside QueueUp the keys alone don't cover (an approval by the
  // platform, a second redirect URL). Setup check shows the platform as
  // needing extra setup instead of ready
  extraSetup?: string[];
  // Keys that add something but are not needed to connect, with the steps to
  // get each. Listed in Setup check
  optionalEnv?: { name: string; description: string; steps: string[] }[];
  // Settings > Setup check: the usage, credit or quota of this server's app
  // on the platform, read with the server keys, or with the login of a
  // connected channel when usageNeedsLogin says these are not enough.
  // Should not throw: an entry can say the platform didn't answer
  appUsage?(login?: Integration): Promise<AppUsage[]>;
  usageNeedsLogin?(): boolean;
  canReadUsage?(login: Integration): boolean;
  // Posting is paid from a balance (AppUsage.balance): it is checked daily,
  // the instance admins hear when it runs low and the editor warns at zero
  prepaidCredits?: boolean;
  // A daily limit of the server's app the platform doesn't report: Setup
  // check counts the posts sent to the platform in the last 24 hours
  dailyPostQuota?: { limit: number; note: string };
  // How long analytics are kept before the platform is asked again (default
  // one hour), for platforms with few calls a day. The last ones are shown
  // when a load fails
  analyticsCacheSeconds?: number;
  oneTimeToken?: boolean;
  isBetweenSteps: boolean;
  pageRequiredToPost?: boolean;
  isPageId?: (internalId: string) => boolean;
  scopes: string[];
  // Asked for at connect only when automations are on (see requestedScopes),
  // never required: a connect without them still works
  optionalScopes?: string[];
  externalUrl?: (
    url: string
  ) => Promise<{ client_id: string; client_secret: string }>;
  mention?: (
    token: string,
    data: { query: string },
    id: string,
    integration: Integration
  ) => Promise<
    | { id: string; label: string; image: string; doNotCache?: boolean }[]
    | { none: true }
  >;
  mentionFormat?(idOrHandle: string, name: string): string;
  fetchPageInformation?(
    accessToken: string,
    data: any
  ): Promise<FetchPageInformationResult>;
  // Automations: the platform webhooks of comments and messages
  grantedScopes?(integration: Integration): Promise<string[] | undefined>; // The permissions the channel's token has now, asked from the platform: fills them for channels connected before they were saved
  automationWebhookGroup?: string; // Providers with the same group share one webhook callback and take each other's deliveries, so they must read the same payload format (Meta apps have a single Instagram callback for Facebook Login and Instagram Login)
  automationVerification?(
    request: AutomationWebhookRequest
  ): Promise<string | boolean>; // GET: the challenge to answer or false, POST: whether the signature is valid
  automationEvents?(payload: any): AutomationEvent[]; // Every comment and message of one webhook delivery
  subscribeToAutomations?(integration: Integration): Promise<void>; // Without it the platform sends no webhook for this channel
  automationCommentExists?(
    integration: Integration,
    comment: AutomationComment
  ): Promise<boolean>; // Asked before answering: the comment is still there, from that person, on that post and recent. A forged or replayed webhook is never answered
}

export interface AutomationWebhookRequest {
  method: string;
  query: Record<string, any>;
  headers: Record<string, any>;
  body?: any;
  rawBody?: Buffer;
}

export type AutomationEvent =
  | {
      type: 'comment';
      accountId: string; // The channel's internalId
      postIds: string[]; // The releaseIds the commented post can be stored with
      commentId: string;
      senderId: string;
      senderName?: string;
      text: string;
    }
  | {
      type: 'message';
      accountId: string;
      senderId: string;
      text: string;
    };

export interface AutomationComment {
  id: string;
  postId: string;
  senderId: string;
}
