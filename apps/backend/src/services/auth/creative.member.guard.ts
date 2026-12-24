import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  RequestMethod,
} from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { Request } from 'express';
import { joinPaths } from '@gitroom/nestjs-libraries/logs/activity.log.interceptor';
import { creativeViewer } from '@gitroom/nestjs-libraries/user/creative.member';

// The only routes graphic designers and content creators can call, every
// other route (also a new one) is refused. All of /creatives is allowed, its
// service limits them to their clients.
export const creativeMemberRoutes = [
  'GET /user/self',
  'GET /user/personal',
  'POST /user/personal',
  'POST /user/password',
  'POST /user/email',
  'POST /user/email/confirm',
  'GET /user/email-notifications',
  'POST /user/email-notifications',
  'POST /user/timezone',
  'POST /user/logout',
  // the way back for who views the app as them
  'POST /user/view-as',
  'GET /user/organizations',
  'POST /user/change-org',
  'POST /user/join-org',
  'GET /notifications',
  'GET /notifications/list',
  'POST /media/upload-server',
  'POST /media/upload-simple',
  'POST /media/save-media',
  // the multipart upload steps, everything else under it is another route
  'POST /media/:endpoint',
  'GET /media/:id/status',
  'POST /logs/errors/client',
  // their own Canva account, setting it up is for the instance admin
  'GET /canva',
  'POST /canva/connect',
  'POST /canva/callback',
  'DELETE /canva/connection',
  'GET /canva/designs',
  'POST /canva/designs',
  'POST /canva/exports',
  'GET /canva/exports/:id',
  'POST /canva/exports/:id/import',
  // the assistant: they get other tools, none of them posts
  'POST /copilot/agent',
  'GET /copilot/list',
  'GET /copilot/:thread/list',
  'PUT /copilot/:thread',
  'DELETE /copilot/:thread',
];

// Compares the route Nest resolved, not the url of the request: a trailing
// slash, another case or encoded characters can't point at another handler
@Injectable()
export class CreativeMemberGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    if (!creativeViewer(request).creativeOnly) {
      return true;
    }

    const controller = Reflect.getMetadata(PATH_METADATA, context.getClass());
    const handler = Reflect.getMetadata(PATH_METADATA, context.getHandler());
    const method = Reflect.getMetadata(METHOD_METADATA, context.getHandler());
    const path = joinPaths(controller, handler);

    if (
      path === '/creatives' ||
      path.startsWith('/creatives/') ||
      creativeMemberRoutes.includes(`${RequestMethod[method]} ${path}`)
    ) {
      return true;
    }

    throw new ForbiddenException(
      'Your role only has access to the creatives and the assistant'
    );
  }
}
