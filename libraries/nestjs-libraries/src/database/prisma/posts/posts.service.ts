import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { PostsRepository } from '@gitroom/nestjs-libraries/database/prisma/posts/posts.repository';
import { CreatePostDto } from '@gitroom/nestjs-libraries/dtos/posts/create.post.dto';
import { MediaDto } from '@gitroom/nestjs-libraries/dtos/media/media.dto';
import dayjs from 'dayjs';
import { IntegrationManager } from '@gitroom/nestjs-libraries/integrations/integration.manager';
import {
  Integration,
  Post,
  Media,
  From,
  CreationMethod,
  State,
  Organization,
} from '@prisma/client';
import { GetPostsDto } from '@gitroom/nestjs-libraries/dtos/posts/get.posts.dto';
import { GetPostsListDto } from '@gitroom/nestjs-libraries/dtos/posts/get.posts.list.dto';
import { groupBy, shuffle, uniqBy } from 'lodash';
import { v4 as uuidv4 } from 'uuid';
import { CreateGeneratedPostsDto } from '@gitroom/nestjs-libraries/dtos/generator/create.generated.posts.dto';
import {
  AnalyticsProblem,
  IntegrationService,
} from '@gitroom/nestjs-libraries/database/prisma/integrations/integration.service';
import { makeId } from '@gitroom/nestjs-libraries/services/make.is';
import utc from 'dayjs/plugin/utc';
import { MediaService } from '@gitroom/nestjs-libraries/database/prisma/media/media.service';
import { ShortLinkService } from '@gitroom/nestjs-libraries/short-linking/short.link.service';
import { CreateTagDto } from '@gitroom/nestjs-libraries/dtos/posts/create.tag.dto';
import {
  minifyPostsList,
  minifyPosts,
} from '@gitroom/helpers/utils/posts.list.minify';
import { getSsrfSafeAxios } from '@gitroom/nestjs-libraries/dtos/webhooks/ssrf.safe.dispatcher';
import sharp from 'sharp';
import { UploadFactory } from '@gitroom/nestjs-libraries/upload/upload.factory';
import { Readable } from 'stream';
import { resolve, sep } from 'path';
import { OpenaiService } from '@gitroom/nestjs-libraries/openai/openai.service';
dayjs.extend(utc);
import * as Sentry from '@sentry/nestjs';
import { TemporalService } from 'nestjs-temporal-core';
import { TypedSearchAttributes } from '@temporalio/common';
import {
  organizationId,
  postId as postIdSearchParam,
} from '@gitroom/nestjs-libraries/temporal/temporal.search.attribute';
import {
  AnalyticsData,
  MediaContent,
  PostDetails,
  PostResponse,
  SocialProvider,
} from '@gitroom/nestjs-libraries/integrations/social/social.integrations.interface';
import { timer } from '@gitroom/helpers/utils/timer';
import { ioRedis } from '@gitroom/nestjs-libraries/redis/redis.service';
import {
  Disconnect,
  PublishedWithError,
  RefreshToken,
} from '@gitroom/nestjs-libraries/integrations/social.abstract';
import { TestPostDto } from '@gitroom/nestjs-libraries/dtos/integrations/test.post.dto';
import { RefreshIntegrationService } from '@gitroom/nestjs-libraries/integrations/refresh.integration.service';
import { hasExtension } from '@gitroom/helpers/utils/has.extension';
import { stripLinks } from '@gitroom/helpers/utils/strip.links';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { stripHtmlValidation } from '@gitroom/helpers/utils/strip.html.validation';
import { postContentPlainText } from '@gitroom/helpers/utils/sanitize.post.content';
import { CreatePublicCommentDto } from '@gitroom/nestjs-libraries/dtos/comments/add.comment.dto';
import { countLength } from '@gitroom/helpers/utils/count.length';
import { ErrorLogService } from '@gitroom/nestjs-libraries/database/prisma/logs/error.log.service';
import { AutomationService } from '@gitroom/nestjs-libraries/database/prisma/automations/automation.service';

// The result of a channel's "Send test post"
export type TestPostResult = {
  published: boolean;
  releaseURL?: string;
  canDelete?: boolean; // the provider can delete its posts
  deleted?: boolean; // the test post was deleted again
  warning?: string; // published, but a follow-up step failed
  error?: string; // the platform's message when nothing was published
  reconnect?: boolean; // the channel has to be reconnected
};

export type ConnectionCheckResult = {
  ok: boolean;
  error?: string; // why the login doesn't work, or why it wasn't checked
  reconnect?: boolean; // the channel has to be reconnected
};

type PostWithConditionals = Post & {
  integration?: Integration;
  childrenPost: Post[];
};

@Injectable()
export class PostsService {
  private storage = UploadFactory.createStorage();
  constructor(
    private _postRepository: PostsRepository,
    private _integrationManager: IntegrationManager,
    private _integrationService: IntegrationService,
    private _mediaService: MediaService,
    private _shortLinkService: ShortLinkService,
    private _openaiService: OpenaiService,
    private _temporalService: TemporalService,
    private _refreshIntegrationService: RefreshIntegrationService,
    private _automationService: AutomationService,
    private _errorLogService: ErrorLogService
  ) {}

  searchForMissingThreeHoursPosts() {
    return this._postRepository.searchForMissingThreeHoursPosts();
  }

  getPostState(id: string) {
    return this._postRepository.getPostState(id);
  }

  updatePost(id: string, postId: string, releaseURL: string) {
    return this._postRepository.updatePost(id, postId, releaseURL);
  }

  updateResolvedRelease(
    id: string,
    orgId: string,
    releaseId: string,
    releaseURL: string
  ) {
    return this._postRepository.updateResolvedRelease(
      id,
      orgId,
      releaseId,
      releaseURL
    );
  }

  async getMissingContent(
    orgId: string,
    postId: string,
    forceRefresh = false
  ): Promise<{ id: string; url: string }[]> {
    const post = await this._postRepository.getPostById(postId, orgId);
    if (!post || post.releaseId !== 'missing') {
      return [];
    }

    const integrationProvider = this._integrationManager.getSocialIntegration(
      post.integration.providerIdentifier
    );

    if (!integrationProvider.missing) {
      return [];
    }

    const getIntegration = post.integration!;

    // A deleted channel is neither refreshed nor called
    if (getIntegration.deletedAt) {
      return [];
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
        return [];
      }

      const { accessToken } = data;

      if (accessToken) {
        getIntegration.token = accessToken;

        if (integrationProvider.refreshWait) {
          await timer(10000);
        }
      } else {
        await this._integrationService.disconnectChannel(orgId, getIntegration);
        return [];
      }
    }

    try {
      return await integrationProvider.missing(
        getIntegration.internalId,
        getIntegration.token
      );
    } catch (e) {
      console.log(e);
      if (e instanceof RefreshToken) {
        return this.getMissingContent(orgId, postId, true);
      }
    }

    return [];
  }

  async getPostById(postId: string, orgId: string) {
    return this._postRepository.getPostById(postId, orgId);
  }

  async getPostTimeline(postId: string, orgId: string) {
    return this._postRepository.getPostTimeline(postId, orgId);
  }

  async updateReleaseId(orgId: string, postId: string, releaseId: string) {
    const post = await this._postRepository.getPostById(postId, orgId);

    // the URL is a bonus: connecting must not fail when it cannot be fetched
    let releaseURL: string | undefined;
    if (post?.releaseId === 'missing') {
      try {
        releaseURL = await this._integrationManager
          .getSocialIntegration(post.integration.providerIdentifier)
          .releaseUrl?.(
            post.integration.token,
            String(releaseId),
            post.integration
          );
      } catch (e) {
        console.log(e);
      }
    }

    return this._postRepository.updateReleaseId(
      postId,
      orgId,
      releaseId,
      releaseURL
    );
  }

  async resolveRelease(
    orgId: string,
    post: {
      id: string;
      releaseId: string;
      releaseURL: string;
      settings: string;
      integration: Integration;
    }
  ) {
    const integrationProvider = this._integrationManager.getSocialIntegration(
      post.integration.providerIdentifier
    );

    const resolved = await integrationProvider.resolveReleaseId?.(
      post.integration.token,
      post.releaseId,
      post.integration,
      JSON.parse(post.settings || '{}'),
      post.releaseURL
    );
    if (
      !resolved ||
      !('postId' in resolved) ||
      resolved.postId === post.releaseId
    ) {
      return {
        releaseId: post.releaseId,
        releaseURL: post.releaseURL,
        pending: !!resolved && 'pending' in resolved,
        unavailable: !!resolved && 'unavailable' in resolved,
      };
    }

    await this._postRepository.updateResolvedRelease(
      post.id,
      orgId,
      resolved.postId,
      resolved.releaseURL
    );
    return {
      releaseId: resolved.postId,
      releaseURL: resolved.releaseURL,
      pending: false,
      unavailable: false,
    };
  }

  async getReleaseURL(
    orgId: string,
    postId: string,
    forceRefresh = false
  ): Promise<{
    releaseURL: string;
    pending?: boolean;
    unavailable?: boolean;
    reconnect?: boolean;
  }> {
    const post = await this._postRepository.getPostById(postId, orgId);
    if (!post || !post.releaseURL) {
      return { releaseURL: '' };
    }

    const integrationProvider = this._integrationManager.getSocialIntegration(
      post.integration.providerIdentifier
    );

    if (!integrationProvider.resolveReleaseId) {
      return { releaseURL: post.releaseURL };
    }

    const getIntegration = post.integration!;

    // only refreshed once the platform rejects the token, so a post that is
    // already resolved never reaches the platform
    if (forceRefresh) {
      const data = await this._refreshIntegrationService.refresh(
        getIntegration
      );
      if (!data) {
        return { releaseURL: post.releaseURL, reconnect: true };
      }

      const { accessToken } = data;

      if (accessToken) {
        getIntegration.token = accessToken;

        if (integrationProvider.refreshWait) {
          await timer(10000);
        }
      } else {
        await this._integrationService.disconnectChannel(orgId, getIntegration);
        return { releaseURL: post.releaseURL, reconnect: true };
      }
    }

    try {
      const { releaseURL, pending, unavailable } = await this.resolveRelease(
        orgId,
        post
      );
      return { releaseURL, pending, unavailable };
    } catch (e) {
      console.log(e);
      if (e instanceof RefreshToken && !forceRefresh) {
        return this.getReleaseURL(orgId, postId, true);
      }
    }

    return { releaseURL: post.releaseURL, pending: true };
  }

  async checkPostAnalytics(
    orgId: string,
    postId: string,
    date: number
  ): Promise<AnalyticsData[] | { missing: true }> {
    return (await this.loadPostAnalytics(orgId, postId, date)).analytics;
  }

  // The numbers of a post, and why there are none when the platform refused
  async loadPostAnalytics(
    orgId: string,
    postId: string,
    date: number,
    forceRefresh = false
  ): Promise<{
    analytics: AnalyticsData[] | { missing: true };
    problem?: AnalyticsProblem;
  }> {
    const post = await this._postRepository.getPostById(postId, orgId);
    if (!post || !post.releaseId) {
      return { analytics: [] };
    }

    if (post.releaseId === 'missing') {
      return { analytics: { missing: true } };
    }

    const integrationProvider = this._integrationManager.getSocialIntegration(
      post.integration.providerIdentifier
    );

    if (!integrationProvider.postAnalytics) {
      return { analytics: [] };
    }

    const getIntegration = post.integration!;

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
        await this._integrationService.disconnectChannel(orgId, getIntegration);
        return { analytics: [], problem: { reconnect: true } };
      }
    }

    const getIntegrationData = await ioRedis.get(
      `integration:${orgId}:${post.id}:${date}`
    );
    if (getIntegrationData) {
      return { analytics: JSON.parse(getIntegrationData) };
    }

    try {
      const { releaseId } = await this.resolveRelease(orgId, post);

      const loadAnalytics = this._integrationService.withPeriodTotals(
        await integrationProvider.postAnalytics(
          getIntegration.internalId,
          getIntegration.token,
          releaseId,
          date,
          getIntegration
        )
      );
      await ioRedis.set(
        `integration:${orgId}:${post.id}:${date}`,
        JSON.stringify(loadAnalytics),
        'EX',
        !process.env.NODE_ENV || process.env.NODE_ENV === 'development'
          ? 1
          : integrationProvider.analyticsCacheSeconds || 3600
      );
      return { analytics: loadAnalytics };
    } catch (e) {
      // Retry once with a refreshed token
      if (e instanceof RefreshToken && !forceRefresh) {
        return this.loadPostAnalytics(orgId, postId, date, true);
      }
      return {
        analytics: [],
        problem: this._integrationService.analyticsProblem(
          orgId,
          getIntegration,
          e
        ),
      };
    }
  }

  // "Send test post" of a channel: publishes a short post right away through
  // the provider's post(), like the post activity does, then deletes it again
  // when the provider can (deletePost). Nothing is stored: no post row, so the
  // calendar, the analytics and the monthly post count never see it. A token
  // the platform rejects is refreshed once and the publish repeated, like the
  // post workflow does.
  async sendTestPost(
    org: Organization,
    integrationId: string,
    body: TestPostDto
  ): Promise<TestPostResult> {
    const integration = await this._integrationService.getIntegrationById(
      org.id,
      integrationId
    );
    if (!integration || integration.deletedAt || integration.type !== 'social') {
      throw new NotFoundException('Channel not found');
    }

    const provider = this._integrationManager.getSocialIntegration(
      integration.providerIdentifier
    );
    if (!provider) {
      throw new NotFoundException('Channel not found');
    }

    if (integration.disabled) {
      return {
        published: false,
        error: 'This channel is disabled, enable it to send a test post',
      };
    }

    if (integration.refreshNeeded) {
      return {
        published: false,
        reconnect: true,
        error: 'This channel has to be reconnected before it can publish',
      };
    }

    if (
      integration.inBetweenSteps ||
      this._integrationService.needsPageSelection(integration, provider)
    ) {
      return {
        published: false,
        error:
          'The connection of this channel was not finished, select its page or account first',
      };
    }

    // like the post activity: nothing is published without a subscription
    if (
      process.env.STRIPE_SECRET_KEY &&
      !(org as Organization & { subscription?: unknown }).subscription
    ) {
      return {
        published: false,
        error: 'No active subscription found for this organization',
      };
    }

    // one test post per channel at a time (a double click publishes twice)
    if (
      !(await ioRedis.set(`test-post:${integration.id}`, '1', 'EX', 300, 'NX'))
    ) {
      return {
        published: false,
        error: 'A test post is already being sent to this channel',
      };
    }

    try {
      return await this.publishTestPost(org, integration, provider, body);
    } finally {
      await ioRedis.del(`test-post:${integration.id}`).catch(() => {});
    }
  }

  private documentProblem(
    provider: SocialProvider,
    media: { path?: string }[][]
  ) {
    return !provider?.documents &&
      media.some((p) => p.some((m) => hasExtension(m?.path, 'pdf')))
      ? `${provider.name.replace(/\n/g, ' ')} can't post a PDF. Use images for this channel, or remove the channel`
      : undefined;
  }

  private async testPostInvalid(
    integration: Integration,
    provider: SocialProvider,
    media: MediaContent[]
  ): Promise<string | undefined> {
    if (provider.dto) {
      const errors = await validate(
        plainToInstance(provider.dto, provider.testPostSettings || {}, {
          enableImplicitConversion: false,
        }) as object,
        { skipMissingProperties: false }
      );
      if (errors.length) {
        return `${provider.name.replace(/\n/g, ' ')} needs settings for every post (${this.firstValidationError(
          errors
        )}), so it can't be tested with a plain post. Schedule a real post from the calendar instead`;
      }
    }

    let additionalSettings: any[] = [];
    try {
      additionalSettings = JSON.parse(integration.additionalSettings || '[]');
    } catch {
      additionalSettings = [];
    }

    let valid: string | true = true;
    try {
      valid =
        this.documentProblem(provider, [media]) ||
        (await provider.checkValidity(
          [
            media.map((m) => ({
              path: m.path,
              ...(m.alt ? { alt: m.alt } : {}),
            })),
          ],
          provider.testPostSettings || {},
          additionalSettings
        ));
    } catch (err: any) {
      valid = err?.message || 'Invalid media';
    }

    return valid === true
      ? undefined
      : `${valid}${media.length ? '' : '. Add an image to the test post'}`;
  }

  private async publishTestPost(
    org: Organization,
    integration: Integration,
    provider: SocialProvider,
    body: TestPostDto
  ): Promise<TestPostResult> {
    let media: MediaContent[] = [];
    if (provider.testPostVideo) {
      media = [
        { type: 'video', path: `${process.env.FRONTEND_URL}/test-post.mp4` },
      ];
    } else if (body.media?.id) {
      const stored = await this._mediaService.getMediaById(body.media.id);
      if (
        !stored ||
        stored.organizationId !== org.id ||
        stored.deletedAt ||
        stored.type !== 'image' ||
        stored.status !== 'ready'
      ) {
        throw new BadRequestException('Pick a ready image of the media library');
      }

      // resolved like the media of a post, without saving it anywhere
      media = await this.updateMedia(
        '',
        [
          {
            id: stored.id,
            path: stored.path,
            ...(stored.alt ? { alt: stored.alt } : {}),
          },
        ],
        provider.convertToJPEG || false,
        false
      );
    }

    // the checks a scheduled post gets: a platform that needs settings for
    // every post (a board, a channel, a video) or media is told so here
    // instead of failing at the platform
    const invalid = await this.testPostInvalid(integration, provider, media);
    if (invalid) {
      return { published: false, error: invalid };
    }

    const details: PostDetails[] = [
      {
        id: uuidv4(),
        message: `QueueUp test post — please ignore (${dayjs
          .utc()
          .format('YYYY-MM-DD HH:mm:ss')} UTC)`,
        settings: provider.testPostSettings || {},
        media,
      },
    ];

    let current = integration;
    let published: PostResponse | undefined;
    let warning: string | undefined;
    try {
      [published] = await this.testPostPublish(current, provider, details);
    } catch (err: any) {
      if (err instanceof RefreshToken) {
        const refreshed = await this._refreshIntegrationService
          .refresh(current, err.message || '')
          .catch(() => false as const);

        if (!refreshed || !refreshed.accessToken) {
          return {
            published: false,
            ...this.loginRejected(org, current, err, 'Test post'),
          };
        }

        if (provider.refreshWait) {
          await timer(10000);
        }

        current = {
          ...current,
          token: refreshed.accessToken,
          refreshToken: refreshed.refreshToken || current.refreshToken,
        };

        try {
          [published] = await this.testPostPublish(current, provider, details);
        } catch (retryErr: any) {
          return this.testPostError(org, current, retryErr);
        }
      } else if (err instanceof PublishedWithError) {
        // live on the platform, a follow-up step failed
        published = {
          id: details[0].id,
          postId: err.releaseId,
          releaseURL: err.releaseURL,
          status: 'success',
        };
        warning = err.message;
      } else {
        return this.testPostError(org, current, err);
      }
    }

    if (!published?.postId && !published?.releaseURL) {
      return {
        published: false,
        error: 'The platform did not return the published post',
      };
    }

    let deleted = false;
    if (provider.deletePost && published.postId) {
      try {
        deleted = await provider.deletePost(
          current.internalId,
          current.token,
          published.postId,
          current
        );
      } catch (err: any) {
        console.error(
          `Could not delete the test post of ${current.providerIdentifier} integration ${current.id}`,
          err?.message || err
        );
      }
    }

    return {
      published: true,
      releaseURL: published.releaseURL || '',
      canDelete: !!provider.deletePost,
      deleted,
      ...(warning ? { warning } : {}),
    };
  }

  // "Check connection": validates the channel's login without publishing
  // anything (the provider's checkConnection), for platforms that can't
  // delete a test post. A refused login is refreshed when it can be,
  // otherwise the channel is flagged for a reconnect (the red mark)
  async checkConnection(
    org: Organization,
    integrationId: string
  ): Promise<ConnectionCheckResult> {
    const integration = await this._integrationService.getIntegrationById(
      org.id,
      integrationId
    );
    if (!integration || integration.deletedAt || integration.type !== 'social') {
      throw new NotFoundException('Channel not found');
    }

    const provider = this._integrationManager.getSocialIntegration(
      integration.providerIdentifier
    );
    if (!provider) {
      throw new NotFoundException('Channel not found');
    }

    if (!provider.checkConnection) {
      return {
        ok: false,
        error:
          'This platform has no connection check yet, send a test post instead',
      };
    }

    if (integration.disabled) {
      return {
        ok: false,
        error: 'This channel is disabled, enable it to check its connection',
      };
    }

    if (
      integration.inBetweenSteps ||
      this._integrationService.needsPageSelection(integration, provider)
    ) {
      return {
        ok: false,
        error:
          'The connection of this channel was not finished, select its page or account first',
      };
    }

    // one check per channel at a time (several tabs, the daily check)
    if (
      !(await ioRedis.set(
        `connection-check:${integration.id}`,
        '1',
        'EX',
        120,
        'NX'
      ))
    ) {
      return {
        ok: false,
        error: 'This channel is already being checked, try again in a minute',
      };
    }

    try {
      const result = await this.runConnectionCheck(integration, provider);
      // the login works again, or was marked by mistake: the mark goes away
      if (result.ok && integration.refreshNeeded) {
        await this._integrationService.clearRefreshNeeded(
          org.id,
          integration.id
        );
      }
      return result;
    } finally {
      await ioRedis.del(`connection-check:${integration.id}`).catch(() => {});
    }
  }

  // The daily connection check (connectionCheckWorkflow): one page of live
  // channels whose platform has a check, each checked like "Check connection"
  // so a dead login gets its red mark before a post fails. Never throws for
  // one channel. Returns the next cursor, or null when all were checked.
  async checkConnections(cursor?: string) {
    const channels = await this._integrationService.getChannelsToCheck(
      this._integrationManager.getConnectionCheckIdentifiers(),
      cursor
    );

    for (const channel of channels) {
      try {
        const integration = await this._integrationService.getIntegrationById(
          channel.organizationId,
          channel.id
        );
        const provider =
          integration &&
          this._integrationManager.getSocialIntegration(
            integration.providerIdentifier
          );
        if (
          !integration ||
          !provider?.checkConnection ||
          // an unfinished connect holds the login, not a page
          this._integrationService.needsPageSelection(integration, provider) ||
          !(await ioRedis.set(
            `connection-check:${integration.id}`,
            '1',
            'EX',
            120,
            'NX'
          ))
        ) {
          continue;
        }

        // a platform that doesn't answer doesn't hold up the others
        try {
          await Promise.race([
            this.runConnectionCheck(integration, provider),
            timer(20000),
          ]);
        } finally {
          await ioRedis
            .del(`connection-check:${integration.id}`)
            .catch(() => {});
        }
      } catch (err) {
        /** checked again tomorrow **/
      }

      // the platforms see one call at a time
      await timer(500);
    }

    return channels.length ? channels[channels.length - 1].id : null;
  }

  // Once per installation (connectionRecheckWorkflow): the first version of the
  // daily check sent Instagram's two stored tokens as one and marked working
  // channels to be reconnected. Every marked channel whose platform accepts
  // its stored login gets the mark removed, the others keep it. Nothing is
  // refreshed, marked or sent. Returns the next cursor, or null at the end.
  async recheckMarkedChannels(cursor?: string) {
    const channels = await this._integrationService.getMarkedChannels(
      this._integrationManager.getConnectionCheckIdentifiers(),
      cursor
    );

    for (const channel of channels) {
      try {
        const integration = await this._integrationService.getIntegrationById(
          channel.organizationId,
          channel.id
        );
        const provider =
          integration &&
          this._integrationManager.getSocialIntegration(
            integration.providerIdentifier
          );
        if (
          !integration?.refreshNeeded ||
          !provider?.checkConnection ||
          this._integrationService.needsPageSelection(integration, provider) ||
          // about to expire: a reconnect is needed anyway
          (!provider.noRefreshBeforeCall &&
            integration.tokenExpiration &&
            dayjs(integration.tokenExpiration).isBefore(dayjs().add(1, 'day')))
        ) {
          continue;
        }

        const works = await Promise.race([
          provider.checkConnection(integration).then(() => true),
          timer(20000).then(() => false),
        ]);
        if (works) {
          await this._integrationService.clearRefreshNeeded(
            channel.organizationId,
            channel.id
          );
          console.log(
            `The login of ${integration.providerIdentifier} integration ${integration.id} works, its reconnect mark was removed`
          );
        }
      } catch (err) {
        /** the login is refused: the mark is right **/
      }

      await timer(500);
    }

    return channels.length ? channels[channels.length - 1].id : null;
  }

  private async runConnectionCheck(
    integration: Integration,
    provider: SocialProvider
  ): Promise<ConnectionCheckResult> {
    const org = { id: integration.organizationId } as Organization;
    try {
      await provider.checkConnection!(integration);
      return { ok: true };
    } catch (err: any) {
      if (!(err instanceof RefreshToken)) {
        return this.connectionCheckError(org, integration, err);
      }

      // a channel that can refresh its login gets a new token, a channel
      // that can't is flagged by refresh() and its admins are told why
      let refreshThrew = false;
      const refreshed = await this._refreshIntegrationService
        .refresh(integration, err.message || '')
        .catch(() => {
          refreshThrew = true;
          return false as const;
        });

      // a refresh that threw (the page could not be found again with the new
      // token) flagged nothing
      if (refreshThrew) {
        return this.connectionCheckError(org, integration, err);
      }

      if (!refreshed || !refreshed.accessToken) {
        return {
          ok: false,
          ...this.loginRejected(org, integration, err, 'Connection check'),
        };
      }

      if (provider.refreshWait) {
        await timer(10000);
      }

      try {
        await provider.checkConnection!({
          ...integration,
          token: refreshed.accessToken,
          refreshToken: refreshed.refreshToken || integration.refreshToken,
        });
        return { ok: true };
      } catch (retryErr: any) {
        return this.connectionCheckError(org, integration, retryErr);
      }
    }
  }

  private async connectionCheckError(
    org: Organization,
    integration: Integration,
    err: any
  ): Promise<ConnectionCheckResult> {
    if (err instanceof Disconnect) {
      await this._integrationService
        .disconnectChannel(org.id, integration, err.message)
        .catch(() => {});

      return {
        ok: false,
        reconnect: true,
        error: err.message || 'The platform disconnected this channel',
      };
    }

    // refused again with a fresh token: only a reconnect fixes it
    if (err instanceof RefreshToken) {
      const flagged = await this._integrationService
        .refreshNeeded(org.id, integration.id)
        .catch(() => false);
      if (flagged) {
        await this._integrationService
          .informAboutRefreshError(org.id, integration, err.message || '')
          .catch(() => {});
      }

      return {
        ok: false,
        ...this.loginRejected(org, integration, err, 'Connection check'),
      };
    }

    // the platform didn't answer as expected: nothing is flagged, it may be
    // a passing outage
    console.error(
      `Connection check of ${integration.providerIdentifier} integration ${integration.id} failed`,
      err?.details?.[0]?.json || err?.message || err
    );

    return {
      ok: false,
      error:
        !err?.message || err.message === 'Unknown Error'
          ? 'The platform did not answer the check, try again later'
          : err.message,
    };
  }

  // A login the platform refused: its reason (the provider's handleErrors,
  // e.g. Meta's "password changed") for the user and the error log
  private loginRejected(
    org: Organization,
    integration: Integration,
    err: any,
    check: string
  ) {
    const error = err?.message
      ? `The platform rejected the login of this channel: ${err.message}`
      : 'The platform rejected the login of this channel, reconnect the channel and try again';

    this._errorLogService
      .record({
        source: 'integration',
        message: `${check}: ${error}`,
        platform: integration.providerIdentifier,
        organizationId: org.id,
        extra: {
          integrationId: integration.id,
          response: err?.details?.[0]?.json,
        },
      })
      .catch(() => {});

    return { reconnect: true, error };
  }

  private testPostPublish(
    integration: Integration,
    provider: SocialProvider,
    details: PostDetails[]
  ) {
    return provider.post(
      integration.internalId,
      integration.token,
      details,
      integration
    );
  }

  // The provider's own message (its handleErrors), a channel the platform
  // keeps rejecting is flagged for a reconnect like in the post activity
  private async testPostError(
    org: Organization,
    integration: Integration,
    err: any
  ): Promise<TestPostResult> {
    if (err instanceof Disconnect) {
      await this._integrationService
        .disconnectChannel(org.id, integration, err.message)
        .catch(() => {});

      return {
        published: false,
        reconnect: true,
        error: err.message || 'The platform disconnected this channel',
      };
    }

    if (err instanceof RefreshToken) {
      return {
        published: false,
        ...this.loginRejected(org, integration, err, 'Test post'),
      };
    }

    console.error(
      `Test post of ${integration.providerIdentifier} integration ${integration.id} failed`,
      err?.details?.[0]?.json || err?.message || err
    );

    return {
      published: false,
      error:
        !err?.message || err.message === 'Unknown Error'
          ? 'The platform rejected the test post without a reason'
          : err.message,
    };
  }

  // The channel's latest published posts of the period with each one's
  // metrics, for the analytics page. Loaded one after another, so a token
  // refresh made by the first post is reused by the next ones instead of
  // racing it; each post's metrics are cached like the statistics modal's.
  async getChannelPostsAnalytics(
    orgId: string,
    integrationId: string,
    date: number
  ) {
    const days = date > 0 ? date : 7;

    // Nothing to load for a channel that can't be called or has no post metrics
    const integration = await this._integrationService.getIntegrationById(
      orgId,
      integrationId
    );
    if (
      !integration ||
      integration.deletedAt ||
      integration.disabled ||
      integration.refreshNeeded ||
      !this._integrationManager.getSocialIntegration(
        integration.providerIdentifier
      )?.postAnalytics
    ) {
      return [];
    }

    const posts = await this._postRepository.getPublishedPostsByIntegration(
      orgId,
      integrationId,
      dayjs().subtract(days, 'day').toDate(),
      10
    );

    const list = [];
    for (const post of posts) {
      const analytics = await this.checkPostAnalytics(orgId, post.id, days);

      let media: { path?: string; thumbnail?: string } | undefined;
      try {
        media = JSON.parse(post.image || '[]')?.[0];
      } catch (err) {
        media = undefined;
      }

      list.push({
        id: post.id,
        // by characters, so an emoji or a styled letter is never cut in half
        content: Array.from(
          stripHtmlValidation('normal', post.content || '', true)
        )
          .slice(0, 200)
          .join(''),
        image: media?.thumbnail || media?.path || '',
        publishDate: post.publishDate,
        releaseURL: post.releaseURL,
        analytics: Array.isArray(analytics)
          ? analytics.map((metric) => ({
              label: metric.label,
              total: metric.total ?? String(metric.data?.[0]?.total ?? ''),
              ...(metric.average ? { average: true } : {}),
              ...(metric.ratio ? { ratio: true } : {}),
            }))
          : [],
      });
    }

    return list;
  }

  async getStatistics(orgId: string, id: string) {
    const getPost = await this.getPostsRecursively(id, true, orgId, true);
    const content = getPost.map((p) => p.content);
    const shortLinksTracking = await this._shortLinkService.getStatistics(
      content
    );

    return {
      clicks: shortLinksTracking,
    };
  }

  async mapTypeToPost(
    body: CreatePostDto,
    organization: string,
    replaceDraft: boolean = false
  ): Promise<CreatePostDto> {
    if (!body?.posts?.every((p) => p?.integration?.id)) {
      throw new BadRequestException('All posts must have an integration id');
    }

    const mappedValues = {
      ...body,
      type: replaceDraft ? 'schedule' : body?.type,
      posts: await Promise.all(
        body?.posts?.map(async (post) => {
          const integration = await this._integrationService.getIntegrationById(
            organization,
            post.integration.id
          );

          if (!integration) {
            throw new BadRequestException(
              `Integration with id ${post.integration.id} not found`
            );
          }

          return {
            type: replaceDraft ? 'schedule' : body?.type,
            ...post,
            settings: {
              ...(post.settings || ({} as any)),
              __type: integration.providerIdentifier,
            },
          };
        }) || []
      ),
    };

    const validationPipe = new ValidationPipe({
      skipMissingProperties: false,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    });

    return await validationPipe.transform(mappedValues, {
      type: 'body',
      metatype: CreatePostDto,
    });
  }

  async getPostsRecursively(
    id: string,
    includeIntegration = false,
    orgId?: string,
    isFirst?: boolean
  ): Promise<PostWithConditionals[]> {
    const post = await this._postRepository.getPost(
      id,
      includeIntegration,
      orgId,
      isFirst
    );

    if (!post) {
      return [];
    }

    return [
      post!,
      ...(post?.childrenPost?.length
        ? await this.getPostsRecursively(
            post?.childrenPost?.[0]?.id,
            false,
            orgId,
            false
          )
        : []),
    ];
  }

  async getPosts(orgId: string, query: GetPostsDto) {
    return this._postRepository.getPosts(orgId, query);
  }

  async getPostsMinified(orgId: string, query: GetPostsDto) {
    return minifyPosts({
      posts: (await this._postRepository.getPosts(orgId, query, true)).map(
        this.withThumbnail
      ),
    });
  }

  async getPostsList(orgId: string, query: GetPostsListDto) {
    const list = await this._postRepository.getPostsList(orgId, query);
    return minifyPostsList({
      ...list,
      posts: list.posts.map(this.withThumbnail),
    });
  }

  // the calendar cards show the first attachment only
  private withThumbnail({ image, ...post }: any) {
    try {
      const [first] = JSON.parse(image || '[]');
      return { ...post, thumbnail: first?.thumbnail || first?.path };
    } catch (err) {
      return post;
    }
  }

  // persist: false for media that belongs to no post (the "Send test post"
  // of a channel), the resolved list is only returned
  async updateMedia(
    id: string,
    imagesList: any[],
    convertToJPEG = false,
    persist = true
  ) {
    try {
      let imageUpdateNeeded = false;
      const getImageList = await Promise.all(
        (
          await Promise.all(
            (imagesList || []).map(async (p: any) => {
              if (!p.id) {
                return p;
              }

              if (!p.path) {
                imageUpdateNeeded = true;
                return this._mediaService.getMediaById(p.id);
              }

              // the normalizer may have replaced the file after the post was
              // composed; a record still processing publishes the original
              const fresh = await this._mediaService.getMediaById(p.id);
              if (fresh?.status === 'ready' && fresh.path !== p.path) {
                imageUpdateNeeded = true;
                return { ...p, name: fresh.name, path: fresh.path };
              }

              return p;
            })
          )
        )
          .filter((m) => this.isAllowedMediaPath(m?.path))
          .map((m) => {
            return {
              ...m,
              url:
                m.path.indexOf('http') === -1
                  ? process.env.FRONTEND_URL +
                    '/' +
                    process.env.NEXT_PUBLIC_UPLOAD_STATIC_DIRECTORY +
                    m.path
                  : m.path,
              type: 'image',
              path:
                m.path.indexOf('http') === -1
                  ? process.env.UPLOAD_DIRECTORY + m.path
                  : m.path,
            };
          })
          .map(async (m) => {
            if (!convertToJPEG) {
              return m;
            }

            if (hasExtension(m.path, 'png')) {
              imageUpdateNeeded = true;
              // the media url is user-influenced, so it goes through the same
              // SSRF-safe client as the providers' media reads
              const response = await getSsrfSafeAxios().get(m.url, {
                responseType: 'arraybuffer',
              });

              const imageBuffer = Buffer.from(response.data);

              // Use sharp to get the metadata of the image
              const buffer = await sharp(imageBuffer)
                .jpeg({ quality: 100 })
                .toBuffer();

              const { path, originalname } = await this.storage.uploadFile({
                buffer,
                mimetype: 'image/jpeg',
                size: buffer.length,
                path: '',
                fieldname: '',
                destination: '',
                stream: new Readable(),
                filename: '',
                originalname: '',
                encoding: '',
              });

              return {
                ...m,
                name: originalname,
                url:
                  path.indexOf('http') === -1
                    ? process.env.FRONTEND_URL +
                      '/' +
                      process.env.NEXT_PUBLIC_UPLOAD_STATIC_DIRECTORY +
                      path
                    : path,
                type: 'image',
                path:
                  path.indexOf('http') === -1
                    ? process.env.UPLOAD_DIRECTORY + path
                    : path,
              };
            }

            return m;
          })
      );

      if (imageUpdateNeeded && persist) {
        await this._postRepository.updateImages(
          id,
          JSON.stringify(getImageList)
        );
      }

      return getImageList;
    } catch (err: any) {
      return (imagesList || []).filter((m) =>
        this.isAllowedMediaPath(m?.path)
      );
    }
  }

  // a media path that isn't a remote url is read straight from the worker's
  // disk, so it has to resolve inside UPLOAD_DIRECTORY
  private isAllowedMediaPath(path: unknown) {
    if (typeof path !== 'string' || /^https?:\/\//.test(path)) {
      return true;
    }

    // containing "http" anywhere skips the UPLOAD_DIRECTORY prefix, and the
    // providers would then read it relative to the working directory
    if (path.indexOf('http') > -1) {
      return false;
    }

    const base = resolve(String(process.env.UPLOAD_DIRECTORY));
    const filePath = resolve(process.env.UPLOAD_DIRECTORY + path);
    return filePath.startsWith(base + sep);
  }

  async getPostGroupDebugExport(orgId: string, group: string) {
    const loadAll = await this._postRepository.getPostsByGroup(orgId, group);
    const errors = await this._postRepository.getErrorsByPostIds(
      loadAll.map((p) => p.id)
    );
    const posts = this.arrangePostsByGroup(loadAll, undefined);
    const rootPost = posts[0] as any;

    return {
      type: 'draft' as const,
      shortLink: false,
      date: rootPost.publishDate.toISOString(),
      tags:
        rootPost.tags?.map((t: any) => ({
          value: t.tag.id,
          label: t.tag.name,
        })) || [],
      posts: [
        {
          integration: { id: 'REPLACE_WITH_LOCAL_INTEGRATION_ID' },
          group: rootPost.group,
          settings: JSON.parse(rootPost.settings || '{}'),
          value: posts.map((post) => ({
            content: post.content,
            image: JSON.parse(post.image || '[]'),
            delay: post.delay || 0,
          })),
        },
      ],
      _debug: {
        providerIdentifier: rootPost.integration?.providerIdentifier,
        providerName: rootPost.integration?.name,
        state: rootPost.state,
        error: rootPost.error,
        errors: errors.map((e) => ({
          message: e.message,
          platform: e.platform,
          body: e.body,
          createdAt: e.createdAt,
        })),
        originalGroup: group,
        originalPublishDate: rootPost.publishDate,
        exportedAt: new Date().toISOString(),
      },
    };
  }

  async getPostsByGroup(orgId: string, group: string) {
    const loadAll = await this._postRepository.getPostsByGroup(orgId, group);
    const posts = this.arrangePostsByGroup(loadAll, undefined);
    if (!posts.length) {
      throw new NotFoundException('Post not found');
    }

    const batch = posts[0].batchId
      ? await this._postRepository.getPostsByBatch(
          orgId,
          posts[0].batchId,
          group
        )
      : [];

    // the other channels the post was created with, the editor holds one
    // post per channel, and a channel that repeats differently is its own post
    const siblings = uniqBy(
      Object.values(groupBy(batch, (post) => post.group))
        .map((batchPosts) => this.arrangePostsByGroup(batchPosts, undefined))
        .filter(
          (batchPosts) =>
            batchPosts.length &&
            batchPosts[0].integrationId !== posts[0].integrationId &&
            batchPosts[0].intervalInDays === posts[0].intervalInDays
        ),
      (batchPosts) => batchPosts[0].integrationId
    );

    // the editor shows why a channel failed: only the curated reason, never
    // the stored one
    const withReason = async (groupPosts: PostWithConditionals[]) => {
      const loaded = await this.groupForEditor(groupPosts);
      return {
        ...loaded,
        posts: loaded.posts.map((post) => ({
          ...post,
          error:
            post.state === 'ERROR'
              ? this._postRepository.curatedError(
                  post.error,
                  groupPosts[0].integration || undefined
                )
              : null,
        })),
      };
    };

    return {
      ...(await withReason(posts)),
      siblings: await Promise.all(siblings.map(withReason)),
    };
  }

  // the post as the editor loads it, its channel without the tokens
  private async groupForEditor(
    posts: PostWithConditionals[],
    convertToJPEG = false
  ) {
    return {
      group: posts?.[0]?.group,
      posts: await Promise.all(
        (posts || []).map(async ({ integration, ...post }) => ({
          ...post,
          ...(integration
            ? {
                integration: {
                  id: integration.id,
                  name: integration.name,
                  picture: integration.picture,
                  providerIdentifier: integration.providerIdentifier,
                  profile: integration.profile,
                },
              }
            : {}),
          image: await this.updateMedia(
            post.id,
            JSON.parse(post.image || '[]'),
            convertToJPEG
          ),
        }))
      ),
      integrationPicture: posts[0]?.integration?.picture,
      integration: posts[0].integrationId,
      // the editor keeps the automation with the channel's settings, it is
      // taken out of them again when the post is saved
      settings: {
        ...JSON.parse(posts[0].settings || '{}'),
        ...(posts[0].automationId
          ? { automationId: posts[0].automationId }
          : {}),
      },
    };
  }

  arrangePostsByGroup(all: any, parent?: string): PostWithConditionals[] {
    const findAll = all
      .filter((p: any) =>
        !parent ? !p.parentPostId : p.parentPostId === parent
      )
      .map(({ integration, ...all }: any) => ({
        ...all,
        ...(!parent ? { integration } : {}),
      }));

    return [
      ...findAll,
      ...(findAll.length
        ? findAll.flatMap((p: any) => this.arrangePostsByGroup(all, p.id))
        : []),
    ];
  }

  async getPost(orgId: string, id: string, convertToJPEG = false) {
    const posts = await this.getPostsRecursively(id, true, orgId, true);
    if (!posts?.[0]) {
      throw new NotFoundException('Post not found');
    }

    return this.groupForEditor(posts, convertToJPEG);
  }

  async getOldPosts(orgId: string, date: string) {
    return this._postRepository.getOldPosts(orgId, date);
  }

  public async updateTags(orgId: string, post: Post[]): Promise<Post[]> {
    const plainText = JSON.stringify(post);
    const extract = Array.from(
      plainText.match(/\(post:[a-zA-Z0-9-_]+\)/g) || []
    );
    if (!extract.length) {
      return post;
    }

    const ids = (extract || []).map((e) =>
      e.replace('(post:', '').replace(')', '')
    );
    const urls = await this._postRepository.getPostUrls(orgId, ids);
    const replaceTags = (text: string, escape = (url: string) => url) =>
      ids.reduce((acc, value) => {
        const findUrl = urls?.find?.((u) => u.id === value)?.releaseURL || '';
        return acc.replace(new RegExp(`\\(post:${value}\\)`, 'g'), () =>
          escape(findUrl.split(',')[0])
        );
      }, text);

    // the release url is whatever the platform answered, so it only goes where
    // a tag is written, the content and the settings (escaped for their json),
    // and never into the media list, which was validated before this runs
    return post.map((p) => ({
      ...p,
      content: p.content && replaceTags(p.content),
      settings:
        p.settings &&
        replaceTags(p.settings, (url) => JSON.stringify(url).slice(1, -1)),
    }));
  }

  public async checkInternalPlug(
    integration: Integration,
    orgId: string,
    id: string,
    settings: any
  ) {
    const plugs = Object.entries(settings).filter(([key]) => {
      return key.indexOf('plug-') > -1;
    });

    if (plugs.length === 0) {
      return [];
    }

    const parsePlugs = plugs.reduce((all, [key, value]) => {
      const [_, name, identifier] = key.split('--');
      all[name] = all[name] || { name };
      all[name][identifier] = value;
      return all;
    }, {} as any);

    const list: {
      name: string;
      integrations: { id: string }[];
      delay: string;
      active: boolean;
    }[] = Object.values(parsePlugs);

    return (list || []).flatMap((trigger) => {
      return (trigger?.integrations || []).flatMap((int) => ({
        type: 'internal-plug',
        post: id,
        originalIntegration: integration.id,
        integration: int.id,
        plugName: trigger.name,
        orgId: orgId,
        delay: +trigger.delay,
        information: trigger,
      }));
    });
  }

  public async checkPlugs(
    orgId: string,
    providerName: string,
    integrationId: string
  ) {
    const loadAllPlugs = this._integrationManager.getAllPlugs();
    const getPlugs = await this._integrationService.getPlugs(
      orgId,
      integrationId
    );

    const currentPlug = loadAllPlugs.find((p) => p.identifier === providerName);

    return getPlugs
      .filter((plug) => {
        return currentPlug?.plugs?.some(
          (p: any) => p.methodName === plug.plugFunction
        );
      })
      .map((plug) => {
        const runPlug = currentPlug?.plugs?.find(
          (p: any) => p.methodName === plug.plugFunction
        )!;
        return {
          type: 'global',
          plugId: plug.id,
          delay: runPlug.runEveryMilliseconds,
          totalRuns: runPlug.totalRuns,
        };
      });
  }

  async deletePost(orgId: string, group: string) {
    const post = await this._postRepository.deletePost(orgId, group);

    if (post?.id) {
      try {
        const workflows = this._temporalService.client
          .getRawClient()
          ?.workflow.list({
            query: `postId="${post.id}" AND ExecutionStatus="Running"`,
          });

        for await (const executionInfo of workflows) {
          try {
            const workflow =
              await this._temporalService.client.getWorkflowHandle(
                executionInfo.workflowId
              );
            if (
              workflow &&
              (await workflow.describe()).status.name !== 'TERMINATED'
            ) {
              await workflow.terminate();
            }
          } catch (err) {}
        }
      } catch (err) {}

      return { id: post.id };
    }

    return { error: true };
  }

  async countPostsFromDay(orgId: string, date: Date) {
    return this._postRepository.countPostsFromDay(orgId, date);
  }

  getPostByForWebhookId(id: string, integrationId: string) {
    return this._postRepository.getPostByForWebhookId(id, integrationId);
  }

  async startWorkflow(
    taskQueue: string,
    postId: string,
    orgId: string,
    state: State
  ) {
    try {
      const workflows = this._temporalService.client
        .getRawClient()
        ?.workflow.list({
          query: `postId="${postId}" AND ExecutionStatus="Running"`,
        });

      for await (const executionInfo of workflows) {
        try {
          const workflow = await this._temporalService.client.getWorkflowHandle(
            executionInfo.workflowId
          );
          if (
            workflow &&
            (await workflow.describe()).status.name !== 'TERMINATED'
          ) {
            await workflow.terminate();
          }
        } catch (err) {}
      }
    } catch (err) {}

    if (state === 'DRAFT') {
      return;
    }

    try {
      await this._temporalService.client
        .getRawClient()
        ?.workflow.start('postWorkflowV113', {
          workflowId: `post_${postId}`,
          taskQueue: 'main',
          workflowIdConflictPolicy: 'TERMINATE_EXISTING',
          args: [
            {
              taskQueue: taskQueue,
              postId: postId,
              organizationId: orgId,
            },
          ],
          typedSearchAttributes: new TypedSearchAttributes([
            {
              key: postIdSearchParam,
              value: postId,
            },
            {
              key: organizationId,
              value: orgId,
            },
          ]),
        });
    } catch (err) {}
  }

  /**
   * Server-side validation that used to live on the client (`checkValidity` +
   * the manage modal loop). Runs the provider's settings DTO validation, the
   * provider `checkValidity` (media rules) and the empty-content / too-long
   * character checks. Returns one result per post so the frontend can show the
   * same toasts it did before — and so `/posts` can refuse to create invalid
   * posts.
   */
  async validatePosts(
    orgId: string,
    posts: Array<{
      integration: { id: string };
      value: Array<{
        content?: string;
        image?: Array<{ path: string; thumbnail?: string }>;
      }>;
      settings?: any;
    }>
  ) {
    return Promise.all(
      (posts || []).map(async (post) => {
        const integration = await this._integrationService.getIntegrationById(
          orgId,
          post?.integration?.id
        );

        if (!integration) {
          throw new BadRequestException(
            `Integration with id ${post?.integration?.id} not found`
          );
        }

        const provider = this._integrationManager.getSocialIntegration(
          integration.providerIdentifier
        );

        let additionalSettings: any[] = [];
        try {
          additionalSettings = JSON.parse(
            integration.additionalSettings || '[]'
          );
        } catch {
          additionalSettings = [];
        }

        const settings = post.settings || {};
        const media = (post.value || []).map((p) => p.image || []);

        // Settings DTO validation — mirrors the client `form.trigger()`.
        let valid = true;
        let settingsError = '';
        if (provider?.dto) {
          const instance = plainToInstance(provider.dto, settings, {
            enableImplicitConversion: false,
          });
          const validationErrors = await validate(instance as object, {
            skipMissingProperties: false,
          });
          settingsError = this.firstValidationError(validationErrors);
          valid = validationErrors.length === 0;
        }

        // Provider-specific media validation (the old client `checkValidity`).
        let errors: string | true = true;
        try {
          errors =
            this.documentProblem(provider, media) ||
            (await provider.checkValidity(media, settings, additionalSettings));
        } catch (err: any) {
          errors = err?.message || 'Invalid media';
        }

        // Provider rules on the text (e.g. hashtag / mention limits), so a post
        // from the API or an agent is refused now rather than failing later
        if (errors === true && provider.checkContent) {
          try {
            errors = provider.checkContent(
              (post.value || []).map((a) =>
                stripHtmlValidation('normal', a.content || '', true)
              ),
              settings
            );
          } catch (err: any) {
            errors = err?.message || 'Invalid content';
          }
        }

        const maximumCharacters = provider.maxLength(
          additionalSettings,
          settings
        );

        const emptyContent = (post.value || []).some((a) => {
          const strip = stripHtmlValidation('normal', a.content || '', true);
          const length = countLength(integration.providerIdentifier, strip);
          return length === 0 && (a.image || []).length === 0;
        });

        const tooLong = (post.value || []).some((a) => {
          const strip = stripHtmlValidation('normal', a.content || '', true);
          const counted = countLength(integration.providerIdentifier, strip);
          return counted > (maximumCharacters || 1000000);
        });

        return {
          id: integration.id,
          identifier: integration.providerIdentifier,
          name: integration.name,
          valid,
          settingsError,
          errors,
          emptyContent,
          tooLong,
          maximumCharacters,
        };
      })
    );
  }

  /** Returns the first class-validator message (incl. nested children), or ''. */
  private firstValidationError(errors: any[]): string {
    for (const e of errors || []) {
      if (e?.constraints) {
        return Object.values(e.constraints as Record<string, string>)[0] || '';
      }
      const child = e?.children?.length
        ? this.firstValidationError(e.children)
        : '';
      if (child) {
        return child;
      }
    }
    return '';
  }

  async createPost(
    orgId: string,
    body: CreatePostDto,
    creationMethod: CreationMethod,
    keepGroup = false
  ): Promise<any[]> {
    const postList = [];
    const batchId = uuidv4();

    // an automation of another organization or platform is never attached,
    // and one that was deleted since the editor loaded the post is removed
    for (const post of body.posts) {
      if (
        post.automationId &&
        !(await this._automationService.canAttach(
          orgId,
          post.automationId,
          (post.settings as any)?.__type
        ))
      ) {
        post.automationId = '';
      }
    }

    for (const post of body.posts) {
      // the posts to update can't belong to another organization, an id that
      // doesn't exist yet is a new post (the editor makes one for every post)
      const postIds = [
        ...new Set((post.value || []).map((p) => p.id).filter(Boolean)),
      ];
      if (
        postIds.length &&
        (await this._postRepository.countPostsOfOtherOrganizations(
          orgId,
          postIds
        ))
      ) {
        throw new NotFoundException('Post not found');
      }
      const provider = this._integrationManager.getSocialIntegration(
        (post.settings as any)?.__type
      );
      const removeLinks = !!provider?.stripLinks?.();

      const messages = (post.value || []).map((p) => p.content);
      // No point shortlinking links on platforms that strip them out anyway
      const updateContent =
        !body.shortLink || removeLinks
          ? messages
          : await this._shortLinkService.convertTextToShortLinks(
              orgId,
              messages
            );

      post.value = (post.value || []).map((p, i) => ({
        ...p,
        content: removeLinks ? stripLinks(updateContent[i]) : updateContent[i],
      }));

      const { posts } = await this._postRepository.createOrUpdatePost(
        body.type,
        orgId,
        body.type === 'now'
          ? dayjs().format('YYYY-MM-DDTHH:mm:00')
          : post.date || body.date,
        post,
        body.tags,
        creationMethod,
        body.inter,
        keepGroup,
        batchId
      );

      if (!posts?.length) {
        return [] as any[];
      }

      // the platform sends the comments only to a subscribed channel, saving a
      // post is also the moment to renew a subscription the platform dropped
      if (post.automationId) {
        this._automationService
          .subscribeIntegration(orgId, post.integration.id)
          .catch(() => {});
      }

      const existingIds = (post.value || []).map((p) => p.id).filter(Boolean);
      await this.detachStaleAnchors(
        posts.filter((p) => existingIds.includes(p.id))
      );

      if (body.type !== 'update') {
        this.startWorkflow(
          post.settings.__type.split('-')[0].toLowerCase(),
          posts[0].id,
          orgId,
          posts[0].state
        ).catch((err) => {});
      }

      Sentry.metrics.count('post_created', 1);
      postList.push({
        postId: posts[0].id,
        integration: post.integration.id,
      });
    }

    return postList;
  }

  // Update ONLY the provider settings of a not-yet-published post (scheduled or
  // draft). The passed keys are merged into the existing settings; content and
  // publish date stay as they are, so the running publish workflow is left
  // untouched (type "update"). Shared by the agent/MCP tool and the public API
  // PUT /posts/:id/settings so both go through one path.
  async updatePostSettings(
    orgId: string,
    postId: string,
    settings: Record<string, any>,
    creationMethod: CreationMethod
  ) {
    return this.updateUnpublishedPost(
      orgId,
      postId,
      { settings },
      creationMethod
    );
  }

  // Same as updatePostSettings for the media of the main post: the passed list
  // replaces the existing one, an empty list removes all of it.
  async updatePostAttachments(
    orgId: string,
    postId: string,
    attachments: MediaDto[],
    creationMethod: CreationMethod
  ) {
    return this.updateUnpublishedPost(
      orgId,
      postId,
      { image: attachments },
      creationMethod
    );
  }

  private async updateUnpublishedPost(
    orgId: string,
    postId: string,
    changes: { settings?: Record<string, any>; image?: MediaDto[] },
    creationMethod: CreationMethod
  ): Promise<{ postId: string; publishDate: string }> {
    // Ordered as post -> comments, root includes integration and tags.
    const ordered = await this.getPostsRecursively(postId, true, orgId, true);

    const [root] = ordered;
    if (!root) {
      throw new NotFoundException('Post not found');
    }

    if (root.parentPostId) {
      throw new BadRequestException(
        'This id belongs to a comment, pass the id of the main post'
      );
    }

    if (root.state !== 'QUEUE' && root.state !== 'DRAFT') {
      throw new BadRequestException(
        'Only scheduled posts that were not published yet (or drafts) can be updated'
      );
    }

    if (
      root.state === 'QUEUE' &&
      dayjs.utc(root.publishDate).isBefore(dayjs.utc())
    ) {
      throw new BadRequestException(
        'The publish time of this post already passed, it cannot be updated'
      );
    }

    const integration = (root as any).integration;

    let existingSettings: Record<string, any>;
    try {
      existingSettings = JSON.parse(root.settings || '{}');
    } catch (err) {
      existingSettings = {};
    }

    // Merge: only the passed keys change, everything else stays.
    const mergedSettings = {
      ...existingSettings,
      ...(changes.settings || {}),
      __type: integration.providerIdentifier,
    };

    // Keep the existing content/ids so the posts are updated in place (the
    // workflow identity is preserved) - only the passed changes differ.
    const value = ordered.map((p) => {
      let image = [];
      try {
        image = JSON.parse(p.image || '[]');
      } catch (err) {}
      return {
        id: p.id,
        content: p.content,
        delay: p.delay || 0,
        image: p.id === root.id && changes.image ? changes.image : image,
      };
    });

    // Same server-side validation as the dashboard / public create route.
    const [validation] = await this.validatePosts(orgId, [
      {
        integration: { id: integration.id },
        settings: mergedSettings,
        value: value.map((p) => ({ content: p.content, image: p.image })),
      },
    ]);

    if (validation.emptyContent) {
      throw new BadRequestException(
        `${validation.name}: Your post should have at least one character or one image.`
      );
    }

    if (root.state !== 'DRAFT') {
      if (!validation.valid) {
        throw new BadRequestException(
          `${validation.name}: ${
            validation.settingsError || 'Please fix your settings'
          }`
        );
      }

      if (validation.errors !== true) {
        throw new BadRequestException(
          `${validation.name}: ${validation.errors}`
        );
      }

      if (validation.tooLong) {
        throw new BadRequestException(
          `${validation.name}: The maximum characters is ${validation.maximumCharacters}`
        );
      }
    }

    const date = dayjs.utc(root.publishDate).format('YYYY-MM-DDTHH:mm:ss');

    const [output] = await this.createPost(
      orgId,
      {
        date,
        // In-place update: keep the current state and leave the running
        // publish workflow alone.
        type: 'update',
        shortLink: false,
        tags: ((root as any).tags || []).map((t: any) => ({
          value: t.tag.name,
          label: t.tag.name,
        })),
        posts: [
          {
            integration,
            group: root.group,
            settings: mergedSettings,
            value,
          },
        ],
      } as any,
      creationMethod,
      // Keep the group stable: a client may have the calendar open while the
      // post is updated out of band, and the calendar links posts by group.
      true
    );

    if (!output) {
      throw new BadRequestException('Failed to update the post');
    }

    return {
      postId: output.postId,
      publishDate: date,
    };
  }

  async separatePosts(content: string, len: number) {
    return this._openaiService.separatePosts(content, len);
  }

  async changeState(id: string, state: State, err?: any, body?: any) {
    const update = await this._postRepository.changeState(
      id,
      state,
      err,
      body
    );

    // a post that failed to publish also goes to the developer's error log
    if (state === 'ERROR') {
      this._errorLogService
        .record({
          source: 'integration',
          message: update.error || 'No reason given',
          platform: update.integration?.providerIdentifier,
          organizationId: update.organizationId,
          url: `${process.env.FRONTEND_URL}/p/${update.id}?share=true`,
          extra: {
            postId: update.id,
            group: update.group,
            integrationId: update.integrationId,
            // whose post it was, shown in the error log
            ...(update.integration?.name
              ? { channelName: update.integration.name }
              : {}),
            ...(update.integration?.customer?.name
              ? { clientName: update.integration.customer.name }
              : {}),
          },
        })
        .catch(() => {});
    }

    return update;
  }

  async changePostStatus(
    orgId: string,
    id: string,
    status: 'draft' | 'schedule'
  ) {
    const getPostById = await this._postRepository.getPostById(id, orgId);
    if (!getPostById) {
      throw new BadRequestException('Post not found');
    }

    const state: State = status === 'draft' ? 'DRAFT' : 'QUEUE';
    await this._postRepository.changeState(id, state);

    try {
      await this.startWorkflow(
        getPostById.integration.providerIdentifier.split('-')[0].toLowerCase(),
        getPostById.id,
        orgId,
        state
      );
    } catch (err) {}

    return { id, state };
  }

  async changeDate(
    orgId: string,
    id: string,
    date: string,
    action: 'schedule' | 'update' = 'schedule'
  ) {
    const getPostById = await this._postRepository.getPostById(id, orgId);

    // schedule: Set status to QUEUE and change date (reschedule the post)
    // update: Just change the date without changing the status
    const newDate = await this._postRepository.changeDate(
      orgId,
      id,
      date,
      getPostById.state === 'DRAFT',
      action
    );

    if (action === 'schedule') {
      try {
        await this.startWorkflow(
          getPostById.integration.providerIdentifier
            .split('-')[0]
            .toLowerCase(),
          getPostById.id,
          orgId,
          getPostById.state === 'DRAFT' ? 'DRAFT' : 'QUEUE'
        );
      } catch (err) {}
    }

    return newDate;
  }

  async generatePostsDraft(orgId: string, body: CreateGeneratedPostsDto) {
    const getAllIntegrations = (
      await this._integrationService.getIntegrationsList(orgId)
    ).filter((f) => !f.disabled && f.providerIdentifier !== 'reddit');

    // const posts = chunk(body.posts, getAllIntegrations.length);
    const allDates = dayjs()
      .isoWeek(body.week)
      .year(body.year)
      .startOf('isoWeek');

    const dates = [...new Array(7)].map((_, i) => {
      return allDates.add(i, 'day').format('YYYY-MM-DD');
    });

    const findTime = (): string => {
      const totalMinutes = Math.floor(Math.random() * 144) * 10;

      // Convert total minutes to hours and minutes
      const hours = Math.floor(totalMinutes / 60);
      const minutes = totalMinutes % 60;

      // Format hours and minutes to always be two digits
      const formattedHours = hours.toString().padStart(2, '0');
      const formattedMinutes = minutes.toString().padStart(2, '0');
      const randomDate =
        shuffle(dates)[0] + 'T' + `${formattedHours}:${formattedMinutes}:00`;

      if (dayjs(randomDate).isBefore(dayjs())) {
        return findTime();
      }

      return randomDate;
    };

    for (const integration of getAllIntegrations) {
      for (const toPost of body.posts) {
        const group = makeId(10);
        const randomDate = findTime();

        await this.createPost(
          orgId,
          {
            type: 'draft',
            date: randomDate,
            order: '',
            shortLink: false,
            tags: [],
            posts: [
              {
                group,
                integration: {
                  id: integration.id,
                },
                settings: {
                  __type: integration.providerIdentifier as any,
                  title: '',
                  tags: [],
                  subreddit: [],
                },
                value: [
                  ...toPost.list.map((l) => ({
                    id: '',
                    content: l.post,
                    delay: 0,
                    image: [],
                  })),
                  {
                    id: '',
                    delay: 0,
                    content: `Check out the full story here:\n${
                      body.postId || body.url
                    }`,
                    image: [],
                  },
                ],
              },
            ],
          },
          'WEB'
        );
      }
    }
  }

  findAllExistingCategories() {
    return this._postRepository.findAllExistingCategories();
  }

  findAllExistingTopicsOfCategory(category: string) {
    return this._postRepository.findAllExistingTopicsOfCategory(category);
  }

  findPopularPosts(category: string, topic?: string) {
    return this._postRepository.findPopularPosts(category, topic);
  }

  async findFreeDateTime(orgId: string, integrationId?: string) {
    const findTimes = await this._integrationService.findFreeDateTime(
      orgId,
      integrationId
    );
    return this.findFreeDateTimeRecursive(
      orgId,
      findTimes.length ? findTimes : [120, 400, 700],
      dayjs.utc().startOf('day'),
      0
    );
  }

  async createPopularPosts(post: {
    category: string;
    topic: string;
    content: string;
    hook: string;
  }) {
    return this._postRepository.createPopularPosts(post);
  }

  private async findFreeDateTimeRecursive(
    orgId: string,
    times: number[],
    date: dayjs.Dayjs,
    daysChecked: number
  ): Promise<string> {
    // stop searching after a year so an empty times list can never recurse forever
    if (daysChecked > 365) {
      return date
        .clone()
        .add(times[0] || 0, 'minutes')
        .format('YYYY-MM-DDTHH:mm:00');
    }

    const list = await this._postRepository.getPostsCountsByDates(
      orgId,
      times,
      date
    );

    if (!list.length) {
      return this.findFreeDateTimeRecursive(
        orgId,
        times,
        date.add(1, 'day'),
        daysChecked + 1
      );
    }

    const num = list.reduce<null | number>((prev, curr) => {
      if (prev === null || prev > curr) {
        return curr;
      }
      return prev;
    }, null) as number;

    return date.clone().add(num, 'minutes').format('YYYY-MM-DDTHH:mm:00');
  }

  async getComments(previewId: string) {
    const posts = await this.getPostsRecursively(previewId, false);
    const comments = await this._postRepository.getCommentsForPosts(
      posts.map((p) => p.id)
    );

    return comments.map((comment) => ({
      id: comment.id,
      postId: comment.postId,
      parentId: comment.parentId,
      content: comment.content,
      anchorStart: comment.anchorStart,
      anchorEnd: comment.anchorEnd,
      anchorQuote: comment.anchorQuote,
      resolvedAt: comment.resolvedAt,
      createdAt: comment.createdAt,
      name: comment.userId
        ? [comment.user?.name, comment.user?.lastName]
            .filter(Boolean)
            .join(' ')
            .trim() || null
        : comment.displayName,
    }));
  }

  async createPublicComment(
    previewId: string,
    body: CreatePublicCommentDto,
    userId: string | null,
    ip: string
  ) {
    const posts = await this.getPostsRecursively(previewId, false);
    if (!posts.length) {
      throw new NotFoundException('Post not found');
    }

    let post = body.postId ? posts.find((p) => p.id === body.postId) : posts[0];
    if (!post) {
      throw new BadRequestException('Post does not belong to this preview');
    }

    if (!userId) {
      if (!body.displayName?.trim()) {
        throw new BadRequestException('Name is required');
      }
      await this.verifyRecaptcha(body.recaptchaToken, ip);
    }

    const hasStart = typeof body.anchorStart === 'number';
    const hasEnd = typeof body.anchorEnd === 'number';
    if (hasStart !== hasEnd) {
      throw new BadRequestException('Both anchor offsets are required');
    }

    if (body.parentId) {
      const parent = await this._postRepository.getCommentById(body.parentId);
      if (!parent || !posts.some((p) => p.id === parent.postId)) {
        throw new BadRequestException('Parent comment not found');
      }
      if (parent.parentId) {
        throw new BadRequestException(
          'Replies can only be added to a root comment'
        );
      }
      if (hasStart || body.anchorQuote) {
        throw new BadRequestException('Replies cannot be anchored');
      }
      post = posts.find((p) => p.id === parent.postId)!;
    }

    if (hasStart) {
      const plainText = postContentPlainText(post.content);
      if (
        body.anchorStart! < 0 ||
        body.anchorStart! >= body.anchorEnd! ||
        body.anchorEnd! > plainText.length
      ) {
        throw new BadRequestException('Anchor is out of range');
      }
      if (
        body.anchorQuote !== plainText.slice(body.anchorStart!, body.anchorEnd!)
      ) {
        throw new BadRequestException('Anchor does not match the post text');
      }
    }

    return this._postRepository.createComment(
      post.organizationId,
      userId,
      post.id,
      body.content,
      {
        displayName: userId ? undefined : body.displayName!.trim(),
        parentId: body.parentId,
        anchorStart: hasStart ? body.anchorStart : undefined,
        anchorEnd: hasStart ? body.anchorEnd : undefined,
        anchorQuote: hasStart ? body.anchorQuote : undefined,
      }
    );
  }

  private async verifyRecaptcha(token: string | undefined, ip: string) {
    if (!process.env.RECAPTCHA_SECRET_KEY) {
      return;
    }

    if (!token) {
      throw new BadRequestException('Captcha verification failed');
    }

    const result = await (
      await fetch('https://www.google.com/recaptcha/api/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          secret: process.env.RECAPTCHA_SECRET_KEY,
          response: token,
          remoteip: ip,
        }),
      })
    ).json();

    if (!result?.success) {
      throw new BadRequestException('Captcha verification failed');
    }
  }

  async resolveComment(orgId: string, commentId: string, resolved: boolean) {
    const comment = await this._postRepository.getCommentById(commentId);
    if (!comment || comment.post.organizationId !== orgId) {
      throw new NotFoundException('Comment not found');
    }
    if (comment.parentId) {
      throw new BadRequestException('Only root comments can be resolved');
    }

    return this._postRepository.setCommentResolved(
      commentId,
      resolved ? new Date() : null
    );
  }

  // A comment anchored to a span of text keeps its quote but loses the
  // highlight once the span no longer reads the same on the new content.
  async detachStaleAnchors(posts: { id: string; content: string }[]) {
    for (const post of posts) {
      const anchored = await this._postRepository.getAnchoredCommentsForPost(
        post.id
      );
      if (!anchored.length) {
        continue;
      }

      const plainText = postContentPlainText(post.content);
      const stale = anchored
        .filter(
          (c) => c.anchorQuote !== plainText.slice(c.anchorStart!, c.anchorEnd!)
        )
        .map((c) => c.id);

      if (stale.length) {
        await this._postRepository.detachAnchorsForPost(post.id, stale);
      }
    }
  }

  getTags(orgId: string) {
    return this._postRepository.getTags(orgId);
  }

  createTag(orgId: string, body: CreateTagDto) {
    return this._postRepository.createTag(orgId, body);
  }

  editTag(id: string, orgId: string, body: CreateTagDto) {
    return this._postRepository.editTag(id, orgId, body);
  }

  deleteTag(id: string, orgId: string) {
    return this._postRepository.deleteTag(id, orgId);
  }
}
