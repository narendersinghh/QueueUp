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
import { ActivityLogService } from '@gitroom/nestjs-libraries/database/prisma/logs/activity.log.service';
import { resolveActivityRoute } from '@gitroom/nestjs-libraries/logs/activity.routes';
import { ErrorLogService } from '@gitroom/nestjs-libraries/database/prisma/logs/error.log.service';
import { AuthService } from '@gitroom/helpers/auth/auth.service';

const MUTATING = ['POST', 'PUT', 'PATCH', 'DELETE'];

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

  private afterResponse(
    req: Request,
    res: Response,
    path: string,
    result: any
  ) {
    try {
      const status = res.statusCode;
      // @ts-ignore
      const org = req.org as { id: string } | undefined;
      // @ts-ignore
      const user = req.user as
        | { id: string; isSuperAdmin?: boolean }
        | undefined;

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

      // the super admin who did it while viewing the app as this person
      // @ts-ignore
      const viewedBy = req.viewedBy as { id: string; name: string } | undefined;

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
          ...(viewedBy
            ? { metadata: { ...(data.metadata || {}), viewedBy } }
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
      const payload = auth
        ? (AuthService.verifyJWT(String(auth)) as any)
        : null;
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
