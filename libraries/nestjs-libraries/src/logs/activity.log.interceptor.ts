import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { PATH_METADATA } from '@nestjs/common/constants';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { Observable, tap } from 'rxjs';
import { Request, Response } from 'express';
import {
  ActivityCategory,
  ActivityLogService,
  providerLabel,
} from '@gitroom/nestjs-libraries/database/prisma/logs/activity.log.service';
import { ErrorLogService } from '@gitroom/nestjs-libraries/database/prisma/logs/error.log.service';
import { AuthService } from '@gitroom/helpers/auth/auth.service';

export interface ActivityRouteContext {
  params: Record<string, string>;
  // read only for the few whitelisted fields below, never stored as is
  body: any;
  // what the handler returned (undefined for handlers that use @Res())
  result: any;
}

interface ActivityRoute {
  skip?: (ctx: ActivityRouteContext) => boolean;
  category?: ActivityCategory;
  action?: string | ((ctx: ActivityRouteContext) => string);
  summary?: (ctx: ActivityRouteContext) => string;
  entityType?: string;
  entityId?: (ctx: ActivityRouteContext) => string | undefined;
  integrationIds?: (ctx: ActivityRouteContext) => string[];
  metadata?: (ctx: ActivityRouteContext) => Record<string, unknown>;
  // routes without a session (e.g. connecting a channel) take the
  // organization from what they return
  organizationFromResult?: (ctx: ActivityRouteContext) => string | undefined;
}

export interface ResolvedActivity {
  category: ActivityCategory;
  action: string;
  summary: string;
  entityType?: string;
  entityId?: string;
  integrationIds?: string[];
  metadata?: Record<string, unknown>;
  organizationId?: string;
}

const MUTATING = ['POST', 'PUT', 'PATCH', 'DELETE'];
const never = () => true;
const postIntegrations = (ctx: ActivityRouteContext): string[] =>
  Array.isArray(ctx.body?.posts)
    ? ctx.body.posts
        .map((p: any) => p?.integration?.id)
        .filter((id: unknown) => typeof id === 'string')
    : [];
const postGroup = (ctx: ActivityRouteContext) =>
  Array.isArray(ctx.body?.posts) && typeof ctx.body.posts[0]?.group === 'string'
    ? ctx.body.posts[0].group
    : undefined;
const bodyId = (ctx: ActivityRouteContext) =>
  typeof ctx.body?.id === 'string' ? ctx.body.id : undefined;
const bodyIdList = (ctx: ActivityRouteContext) =>
  bodyId(ctx) ? [bodyId(ctx)!] : [];
const paramId = (ctx: ActivityRouteContext) => ctx.params?.id;

const postTypes: Record<string, [string, string]> = {
  draft: ['Saved draft', 'Saved a draft'],
  schedule: ['Scheduled post', 'Scheduled a post'],
  now: ['Published post', 'Published a post now'],
  update: ['Updated post', 'Updated a post'],
};
const createPost = (suffix: string): ActivityRoute => ({
  category: suffix ? 'api' : 'post',
  action: (ctx) =>
    (postTypes[ctx.body?.type]?.[0] || 'Created post') + suffix,
  summary: (ctx) => (postTypes[ctx.body?.type]?.[1] || 'Created a post') + suffix,
  entityType: 'post',
  entityId: postGroup,
  integrationIds: postIntegrations,
  metadata: (ctx) => ({
    type: typeof ctx.body?.type === 'string' ? ctx.body.type : undefined,
    group: postGroup(ctx),
  }),
});
const crud = (
  category: ActivityCategory,
  noun: string,
  entityType: string
): Record<'create' | 'update' | 'delete', ActivityRoute> => ({
  create: { category, action: `Created ${noun}`, entityType },
  update: { category, action: `Updated ${noun}`, entityType, entityId: paramId },
  delete: { category, action: `Deleted ${noun}`, entityType, entityId: paramId },
});
const signatures = crud('settings', 'signature', 'signature');
const hashtags = crud('settings', 'hashtag group', 'hashtag-group');
const webhooks = crud('settings', 'webhook', 'webhook');
const sets = crud('settings', 'set', 'set');
const autoposts = crud('settings', 'auto post', 'autopost');
const automations = crud('other', 'automation', 'automation');
const tags = crud('post', 'tag', 'tag');
const oauthApp = crud('settings', 'OAuth app', 'oauth-app');
const uploaded: ActivityRoute = { category: 'media', action: 'Uploaded media' };
const channel = (action: string): ActivityRoute => ({
  category: 'channel',
  action,
  entityType: 'channel',
  entityId: paramId,
  integrationIds: (ctx) => (paramId(ctx) ? [paramId(ctx)] : []),
});
const creative = (action: string): ActivityRoute => ({
  category: 'post',
  action,
  entityType: 'creative',
  entityId: paramId,
});
const channelFromBody = (action: string): ActivityRoute => ({
  category: 'channel',
  action,
  entityType: 'channel',
  entityId: bodyId,
  integrationIds: bodyIdList,
});

// "METHOD /route/pattern" => what it means for a person reading the log.
// Routes not listed fall back to the prefix table below.
export const activityRoutes: Record<string, ActivityRoute> = {
  // posts
  'POST /posts': createPost(''),
  'DELETE /posts/:group': {
    category: 'post',
    action: 'Deleted post',
    entityType: 'post',
    entityId: (ctx) => ctx.params?.group,
  },
  'PUT /posts/:id/date': {
    category: 'post',
    action: 'Rescheduled post',
    summary: () => 'Moved a post to another date',
    entityType: 'post',
    entityId: paramId,
  },
  'PUT /posts/:id/release-id': {
    category: 'post',
    action: 'Updated post link',
    entityType: 'post',
    entityId: paramId,
  },
  'POST /posts/:id/comments': {
    category: 'post',
    action: 'Commented on post',
    entityType: 'post',
    entityId: paramId,
  },
  'PUT /posts/comments/:commentId/resolve': {
    category: 'post',
    action: 'Resolved comment',
    entityType: 'comment',
    entityId: (ctx) => ctx.params?.commentId,
  },
  'POST /posts/tags': tags.create,
  'PUT /posts/tags/:id': tags.update,
  'DELETE /posts/tags/:id': tags.delete,
  'POST /posts/generator/draft': {
    category: 'post',
    action: 'Created AI draft',
  },
  'POST /posts/should-shortlink': { skip: never },
  'POST /posts/valid': { skip: never },
  'POST /posts/separate-posts': { skip: never },
  'POST /posts/generator': { skip: never },

  // review links (the decisions of the clients are logged by the service)
  'POST /review-links': {
    category: 'post',
    action: 'Created review link',
    summary: (ctx) =>
      `Created a review link for ${
        ctx.result?.customer?.name || 'all channels'
      }`,
    entityType: 'review-link',
    entityId: (ctx) =>
      typeof ctx.result?.id === 'string' ? ctx.result.id : undefined,
  },
  'DELETE /review-links/:id': {
    category: 'post',
    action: 'Revoked review link',
    entityType: 'review-link',
    entityId: paramId,
  },

  // creatives
  'POST /creatives': {
    category: 'post',
    action: 'Created creative',
    entityType: 'creative',
    entityId: (ctx) =>
      typeof ctx.result?.id === 'string' ? ctx.result.id : undefined,
  },
  'POST /creatives/requests': {
    category: 'post',
    action: 'Created creative requests',
    entityType: 'creative',
  },
  'PUT /ai-settings': {
    category: 'settings',
    action: 'Changed the AI service',
    entityType: 'organization',
  },
  'DELETE /ai-settings': {
    category: 'settings',
    action: 'Removed the AI service',
    entityType: 'organization',
  },
  'PUT /ai-settings/images': {
    category: 'settings',
    action: 'Changed the AI service for images',
    entityType: 'organization',
  },
  'DELETE /ai-settings/images': {
    category: 'settings',
    action: 'Removed the AI service for images',
    entityType: 'organization',
  },
  'PUT /creatives/settings': {
    category: 'settings',
    action: 'Updated how long creative files are kept',
    entityType: 'organization',
  },
  'PUT /creatives/:id': creative('Updated creative'),
  'DELETE /creatives/:id': creative('Deleted creative'),
  'PUT /creatives/clients/:id': {
    category: 'settings',
    action: 'Updated client information',
    entityType: 'customer',
    entityId: paramId,
  },
  'POST /creatives/:id/versions': creative('Submitted creative version'),
  'POST /creatives/:id/versions/:number/restore': creative(
    'Restored creative version'
  ),
  'POST /creatives/:id/comments': creative('Commented on creative'),
  'POST /creatives/:id/comments/:eventId/resolve': creative(
    'Resolved or reopened a creative note'
  ),
  'POST /creatives/:id/changes': creative('Requested creative changes'),
  'POST /creatives/:id/approve': creative('Approved creative'),
  'POST /creatives/:id/scheduled': creative('Scheduled creative'),
  'POST /creatives/:id/reopen': creative('Reopened creative'),

  // channels
  'POST /integrations/social-connect/:integration': {
    category: 'channel',
    action: (ctx) =>
      ctx.body?.refresh ? 'Reconnected channel' : 'Connected channel',
    summary: (ctx) =>
      `${ctx.body?.refresh ? 'Reconnected' : 'Connected'} ${providerLabel(
        ctx.params?.integration
      )} channel${ctx.result?.name ? ` (${ctx.result.name})` : ''}`,
    entityType: 'channel',
    entityId: (ctx) =>
      typeof ctx.result?.id === 'string' ? ctx.result.id : undefined,
    metadata: (ctx) => ({ provider: ctx.params?.integration }),
    organizationFromResult: (ctx) =>
      typeof ctx.result?.organizationId === 'string'
        ? ctx.result.organizationId
        : undefined,
  },
  'POST /integrations/provider/:id/connect': channel('Selected channel page'),
  'DELETE /integrations/provider/:id/connect': channel(
    'Cancelled channel page selection'
  ),
  'POST /integrations/connect-link': {
    category: 'channel',
    action: 'Created connect link',
  },
  'POST /integrations/disable': channelFromBody('Disabled channel'),
  'POST /integrations/enable': channelFromBody('Enabled channel'),
  'DELETE /integrations': channelFromBody('Deleted channel'),
  'POST /integrations/:id/settings': channel('Updated channel settings'),
  'POST /integrations/:id/nickname': channel('Renamed channel'),
  'PUT /integrations/:id/custom-name': channel('Renamed channel'),
  'POST /integrations/:id/time': channel('Updated posting times'),
  'PUT /integrations/:id/group': channel('Moved channel to a customer'),
  'PUT /integrations/:id/customer-name': channel('Updated channel customer'),
  'PUT /integrations/customers/:id': {
    category: 'channel',
    action: 'Renamed customer',
    entityType: 'customer',
    entityId: paramId,
  },
  'POST /integrations/:id/plugs': channel('Updated channel plugs'),
  'PUT /integrations/plugs/:id/activate': {
    category: 'channel',
    action: 'Turned a plug on or off',
    entityType: 'plug',
    entityId: paramId,
  },
  'POST /integrations/mentions': { skip: never },
  'POST /integrations/function': { skip: never },

  // team
  'POST /settings/team': { category: 'team', action: 'Invited team member' },
  'POST /settings/team/invites/:id/resend': {
    category: 'team',
    action: 'Sent an invitation again',
  },
  'DELETE /settings/team/invites/:id': {
    category: 'team',
    action: 'Cancelled an invitation',
  },
  'POST /settings/team/add': { category: 'team', action: 'Added team member' },
  'PUT /settings/team/:id': {
    category: 'team',
    action: 'Changed team member',
    entityType: 'user',
    entityId: paramId,
  },
  'DELETE /settings/team/:id': {
    category: 'team',
    action: 'Removed team member',
    entityType: 'user',
    entityId: paramId,
  },
  'POST /user/join-org': { category: 'team', action: 'Joined organization' },

  // account and settings
  'POST /user/logout': { category: 'auth', action: 'Signed out' },
  'POST /user/change-org': {
    category: 'auth',
    action: 'Switched organization',
  },
  'POST /user/impersonate': { category: 'auth', action: 'Impersonated user' },
  'POST /user/delete-account': { category: 'auth', action: 'Deleted account' },
  'POST /user/personal': { category: 'settings', action: 'Updated profile' },
  'POST /user/email-notifications': {
    category: 'settings',
    action: 'Updated email notifications',
  },
  'POST /user/timezone': { category: 'settings', action: 'Updated timezone' },
  'POST /user/api-key/rotate': {
    category: 'api',
    action: 'Rotated API key',
  },
  'POST /user/t': { skip: never },
  'POST /settings/shortlink': {
    category: 'settings',
    action: 'Updated short link preference',
  },
  'DELETE /user/approved-apps/:id': {
    category: 'settings',
    action: 'Revoked app access',
    entityType: 'app',
    entityId: paramId,
  },
  'POST /user/oauth-app': oauthApp.create,
  'PUT /user/oauth-app': { category: 'settings', action: 'Updated OAuth app' },
  'DELETE /user/oauth-app': {
    category: 'settings',
    action: 'Deleted OAuth app',
  },
  'POST /user/oauth-app/rotate-secret': {
    category: 'settings',
    action: 'Rotated OAuth app secret',
  },
  'POST /oauth/authorize': { category: 'settings', action: 'Authorized app' },
  'POST /signatures': signatures.create,
  'PUT /signatures/:id': signatures.update,
  'DELETE /signatures/:id': signatures.delete,
  'POST /hashtag-groups': hashtags.create,
  'PUT /hashtag-groups/:id': hashtags.update,
  'DELETE /hashtag-groups/:id': hashtags.delete,
  'POST /webhooks': webhooks.create,
  'PUT /webhooks': { category: 'settings', action: 'Updated webhook' },
  'DELETE /webhooks/:id': webhooks.delete,
  'POST /webhooks/send': { category: 'settings', action: 'Sent test webhook' },
  'POST /sets': sets.create,
  'PUT /sets': { category: 'settings', action: 'Updated set' },
  'DELETE /sets/:id': sets.delete,
  'POST /autopost': autoposts.create,
  'PUT /autopost/:id': autoposts.update,
  'DELETE /autopost/:id': autoposts.delete,
  'POST /autopost/:id/active': {
    category: 'settings',
    action: 'Turned auto post on or off',
    entityType: 'autopost',
    entityId: paramId,
  },
  'POST /autopost/send': { category: 'settings', action: 'Tested auto post' },
  'POST /automations': automations.create,
  'PUT /automations/:id': automations.update,
  'DELETE /automations/:id': automations.delete,
  'PUT /automations/:id/activate': {
    category: 'other',
    action: 'Turned automation on or off',
    entityType: 'automation',
    entityId: paramId,
  },
  'POST /third-party/:identifier': {
    category: 'settings',
    action: 'Added third-party app',
    metadata: (ctx) => ({ provider: ctx.params?.identifier }),
  },
  'DELETE /third-party/:id': {
    category: 'settings',
    action: 'Removed third-party app',
    entityType: 'third-party',
    entityId: paramId,
  },
  'POST /third-party/:id/submit': {
    category: 'media',
    action: 'Generated with third-party app',
  },
  'POST /third-party/:id/import': {
    category: 'media',
    action: 'Imported media from third-party app',
  },
  'POST /third-party/function/:id/:functionName': { skip: never },

  // media
  'POST /media/upload-server': uploaded,
  'POST /media/upload-simple': uploaded,
  'POST /media/save-media': uploaded,
  'POST /media/upload-from-url': uploaded,
  // the multipart upload steps are progress, only the completion counts
  'POST /media/:endpoint': {
    ...uploaded,
    skip: (ctx) => ctx.params?.endpoint !== 'complete-multipart-upload',
  },
  'DELETE /media/:id': {
    category: 'media',
    action: 'Deleted media',
    entityType: 'media',
    entityId: paramId,
  },
  'POST /media/information': {
    category: 'media',
    action: 'Updated media details',
  },
  'POST /media/generate-video': { category: 'media', action: 'Generated video' },
  'POST /media/generate-image': { category: 'media', action: 'Generated image' },
  'POST /media/generate-image-with-prompt': {
    category: 'media',
    action: 'Generated image',
  },
  'POST /media/video/function': { skip: never },
  'POST /clipping': { category: 'media', action: 'Started clipping' },

  // billing
  'POST /billing/subscribe': { category: 'billing', action: 'Changed plan' },
  'POST /billing/cancel': {
    category: 'billing',
    action: 'Cancelled subscription',
  },
  'POST /billing/finish-trial': {
    category: 'billing',
    action: 'Finished trial',
  },
  'POST /billing/apply-coupon': {
    category: 'billing',
    action: 'Applied coupon',
  },

  // public API
  'POST /public/v1/posts': createPost(' via API'),
  'DELETE /public/v1/posts/:id': {
    category: 'api',
    action: 'Deleted post via API',
    entityType: 'post',
    entityId: paramId,
  },
  'DELETE /public/v1/posts/group/:group': {
    category: 'api',
    action: 'Deleted post via API',
    entityType: 'post',
    entityId: (ctx) => ctx.params?.group,
  },
  'POST /public/v1/upload': { category: 'api', action: 'Uploaded media via API' },
  'POST /public/v1/upload-from-url': {
    category: 'api',
    action: 'Uploaded media via API',
  },
  'DELETE /public/v1/integrations/:id': {
    ...channel('Deleted channel via API'),
    category: 'api',
  },
  'PUT /public/v1/posts/:id/status': {
    category: 'api',
    action: 'Changed post status via API',
    entityType: 'post',
    entityId: paramId,
  },
  'POST /public/v1/video/function': { skip: never },
  'POST /public/v1/integration-trigger/:id': { skip: never },

  // the logs themselves
  'POST /logs/errors/client': { skip: never },
  'PUT /logs/settings': {
    category: 'settings',
    action: 'Updated log retention',
    metadata: (ctx) => ({
      activityRetentionDays: ctx.body?.activityRetentionDays,
      errorRetentionDays: ctx.body?.errorRetentionDays,
    }),
  },
  'POST /logs/errors/bulk': {
    category: 'other',
    action: 'Updated errors',
    summary: (ctx) =>
      `Errors: ${String(ctx.body?.action)} ${
        Array.isArray(ctx.body?.ids) ? ctx.body.ids.length : 0
      } selected`,
  },
  'POST /logs/errors/bulk-filter': {
    category: 'other',
    action: 'Updated errors',
    summary: (ctx) => `Errors: ${String(ctx.body?.action)} all matching`,
  },
};

// longest prefix first: [prefix, category (null = not logged), noun, verb
// of a POST when it doesn't create anything]
const prefixes: Array<[string, ActivityCategory | null, string, string?]> = [
  ['/copilot', null, ''],
  ['/notifications', null, ''],
  ['/public/v1', 'api', 'item via API'],
  ['/settings/team', 'team', 'team', 'Updated'],
  ['/user/oauth-app', 'settings', 'OAuth app'],
  ['/posts', 'post', 'post'],
  ['/integrations', 'channel', 'channel', 'Updated'],
  ['/media', 'media', 'media', 'Updated'],
  ['/clipping', 'media', 'clip'],
  ['/billing', 'billing', 'billing', 'Updated'],
  ['/signatures', 'settings', 'signature'],
  ['/hashtag-groups', 'settings', 'hashtag group'],
  ['/webhooks', 'settings', 'webhook'],
  ['/sets', 'settings', 'set'],
  ['/autopost', 'settings', 'auto post'],
  ['/third-party', 'settings', 'third-party app'],
  ['/automations', 'other', 'automation'],
  ['/settings', 'settings', 'settings', 'Updated'],
  ['/user', 'settings', 'settings', 'Updated'],
  ['/logs', 'settings', 'log settings', 'Updated'],
];

const verbs: Record<string, string> = {
  POST: 'Created',
  PUT: 'Updated',
  PATCH: 'Updated',
  DELETE: 'Deleted',
};

// Turn a request into a log line, null when it is not worth logging
export const resolveActivityRoute = (
  method: string,
  path: string,
  ctx: ActivityRouteContext
): ResolvedActivity | null => {
  const route = activityRoutes[`${method} ${path}`];

  if (route) {
    if (route.skip?.(ctx)) {
      return null;
    }

    const action =
      typeof route.action === 'function'
        ? route.action(ctx)
        : route.action || `${verbs[method] || method} ${path}`;

    const metadata = route.metadata?.(ctx);
    const cleanMetadata = metadata
      ? Object.fromEntries(
          Object.entries(metadata).filter(([, value]) => value !== undefined)
        )
      : undefined;

    return {
      category: route.category || 'other',
      action,
      summary: route.summary?.(ctx) || action,
      entityType: route.entityType,
      entityId: route.entityId?.(ctx) || undefined,
      integrationIds: route.integrationIds?.(ctx),
      metadata:
        cleanMetadata && Object.keys(cleanMetadata).length
          ? cleanMetadata
          : undefined,
      organizationId: route.organizationFromResult?.(ctx),
    };
  }

  const prefix = prefixes.find(
    ([p]) => path === p || path.startsWith(p + '/')
  );

  if (prefix && !prefix[1]) {
    return null;
  }

  const verb =
    (method === 'POST' && prefix?.[3]) || verbs[method] || method;
  const entityId =
    ctx.params?.id ||
    ctx.params?.group ||
    Object.values(ctx.params || {}).find((v) => typeof v === 'string');

  return {
    category: prefix?.[1] || 'other',
    action: prefix ? `${verb} ${prefix[2]}` : `${method} ${path}`,
    summary: `${method} ${path}`,
    entityId: entityId || undefined,
  };
};

export const joinPaths = (...parts: unknown[]) => {
  const path = parts
    .map((part) => (Array.isArray(part) ? part[0] : part))
    .filter((part) => typeof part === 'string')
    .join('/')
    .replace(/\/+/g, '/')
    .replace(/\/$/, '');
  return path.startsWith('/') ? path || '/' : '/' + path;
};

export const clientIp = (req: Request) =>
  String(req.headers?.['x-forwarded-for'] || '')
    .split(',')[0]
    .trim() ||
  req.ip ||
  undefined;

// Records every successful change made through the API (activity log) and
// the 5xx responses no exception filter saw (error log). Runs after the
// response is sent and never touches the response.
@Injectable()
export class ActivityLogInterceptor implements NestInterceptor {
  constructor(
    private _activityLogService: ActivityLogService,
    private _errorLogService: ErrorLogService
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    let result: any;
    try {
      const req = context.switchToHttp().getRequest<Request>();
      const res = context.switchToHttp().getResponse<Response>();
      const path = joinPaths(
        Reflect.getMetadata(PATH_METADATA, context.getClass()),
        Reflect.getMetadata(PATH_METADATA, context.getHandler())
      );

      res.once('finish', () => {
        this.afterResponse(req, res, path, result);
      });
    } catch (err) {
      /** logging must never break the request **/
    }

    return next.handle().pipe(
      tap((value) => {
        result = value;
      })
    );
  }

  private afterResponse(req: Request, res: Response, path: string, result: any) {
    try {
      const status = res.statusCode;
      // @ts-ignore
      const org = req.org as { id: string } | undefined;
      // @ts-ignore
      const user = req.user as { id: string; isSuperAdmin?: boolean } | undefined;

      // @ts-ignore
      if (status >= 500 && !req.errorLogged) {
        this._errorLogService
          .record({
            source: 'backend',
            message: `${req.method} ${path} responded ${status}`,
            url: path,
            method: req.method,
            statusCode: status,
            organizationId: org?.id,
            userId: user?.id,
          })
          .catch(() => {});
        return;
      }

      if (status < 200 || status >= 300 || !MUTATING.includes(req.method)) {
        return;
      }

      const activity = resolveActivityRoute(req.method, path, {
        params: (req.params || {}) as Record<string, string>,
        body: req.body,
        result,
      });

      const organizationId = org?.id || activity?.organizationId;
      if (!activity || !organizationId) {
        return;
      }

      const impersonated =
        !!user?.isSuperAdmin &&
        !!(req.cookies?.impersonate || req.headers?.impersonate);

      const { organizationId: _, ...data } = activity;
      this._activityLogService
        .record({
          ...data,
          organizationId,
          userId:
            user?.id ||
            // @ts-ignore
            req.oauthUserId ||
            (org ? undefined : this.sessionUserId(req)),
          method: req.method,
          path,
          statusCode: status,
          ip: clientIp(req),
          userAgent: req.headers?.['user-agent'],
          ...(impersonated
            ? { metadata: { ...(data.metadata || {}), impersonated: true } }
            : {}),
        })
        .catch(() => {});
    } catch (err) {
      /** logging must never break the request **/
    }
  }

  // routes without the auth middleware: the user of a valid session cookie
  private sessionUserId(req: Request) {
    try {
      const auth = req.headers?.auth || req.cookies?.auth;
      const payload = auth ? (AuthService.verifyJWT(String(auth)) as any) : null;
      return typeof payload?.id === 'string' ? payload.id : undefined;
    } catch (err) {
      return undefined;
    }
  }
}

export const ACTIVITY_LOG_INTERCEPTOR = {
  provide: APP_INTERCEPTOR,
  useClass: ActivityLogInterceptor,
};
