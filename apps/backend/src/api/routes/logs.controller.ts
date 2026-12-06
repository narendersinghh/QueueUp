import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Post,
  Put,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { Organization, User } from '@prisma/client';
import { GetOrgFromRequest } from '@gitroom/nestjs-libraries/user/org.from.request';
import { GetUserFromRequest } from '@gitroom/nestjs-libraries/user/user.from.request';
import { UserAgent } from '@gitroom/nestjs-libraries/user/user.agent';
import { ThrottlerRealIpGuard } from '@gitroom/nestjs-libraries/throttler/throttler.provider';
import { OrganizationService } from '@gitroom/nestjs-libraries/database/prisma/organizations/organization.service';
import { ActivityLogService } from '@gitroom/nestjs-libraries/database/prisma/logs/activity.log.service';
import { ErrorLogService } from '@gitroom/nestjs-libraries/database/prisma/logs/error.log.service';
import { logsExportFileName } from '@gitroom/nestjs-libraries/database/prisma/logs/logs.export';
import {
  ActivityLogQueryDto,
  ClientErrorDto,
  ErrorLogBulkDto,
  ErrorLogBulkFilterDto,
  ErrorLogQueryDto,
  LogsSettingsDto,
} from '@gitroom/nestjs-libraries/dtos/logs/logs.dto';

type OrgWithRole = Organization & { users?: { role: string }[] };

const sendExport = (res: Response, name: string, text: string) => {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${logsExportFileName(name)}"`
  );
  res.status(200).send(text);
};

@ApiTags('Logs')
@Controller('/logs')
export class LogsController {
  constructor(
    private _activityLogService: ActivityLogService,
    private _errorLogService: ErrorLogService,
    private _organizationService: OrganizationService
  ) {}

  // admins of the organization, and the admins of the instance
  private viewer(
    user: User,
    org: OrgWithRole,
    scope?: 'org' | 'all'
  ) {
    const role = org?.users?.[0]?.role;
    if (!user?.isSuperAdmin && role !== 'ADMIN' && role !== 'SUPERADMIN') {
      throw new ForbiddenException(
        'Only an admin of this organization can see the logs'
      );
    }

    return {
      orgId: org.id,
      userId: user.id,
      isInstanceAdmin: !!user.isSuperAdmin,
      scope: user.isSuperAdmin && scope === 'all' ? scope : ('org' as const),
    };
  }

  @Get('/settings')
  getSettings(
    @GetUserFromRequest() user: User,
    @GetOrgFromRequest() org: OrgWithRole
  ) {
    this.viewer(user, org);
    return this._organizationService.getLogsRetention(org.id);
  }

  @Put('/settings')
  updateSettings(
    @GetUserFromRequest() user: User,
    @GetOrgFromRequest() org: OrgWithRole,
    @Body() body: LogsSettingsDto
  ) {
    this.viewer(user, org);
    return this._organizationService.updateLogsRetention(org.id, body);
  }

  @Get('/activity')
  getActivity(
    @GetUserFromRequest() user: User,
    @GetOrgFromRequest() org: OrgWithRole,
    @Query() query: ActivityLogQueryDto
  ) {
    return this._activityLogService.getActivities(
      this.viewer(user, org, query.scope),
      query
    );
  }

  @Get('/activity/export')
  async exportActivity(
    @GetUserFromRequest() user: User,
    @GetOrgFromRequest() org: OrgWithRole,
    @Query() query: ActivityLogQueryDto,
    @Res() res: Response
  ) {
    const text = await this._activityLogService.exportActivities(
      this.viewer(user, org, query.scope),
      query,
      org.name
    );
    sendExport(res, 'activity-log', text);
  }

  @Post('/errors/client')
  @UseGuards(ThrottlerRealIpGuard)
  @Throttle({ default: { limit: 120, ttl: 600000 } })
  async reportClientError(
    @GetUserFromRequest() user: User,
    @GetOrgFromRequest() org: Organization,
    @Body() body: ClientErrorDto,
    @UserAgent() userAgent: string
  ) {
    await this._errorLogService.recordClientError(
      body,
      { organizationId: org?.id, userId: user?.id },
      userAgent
    );
    return { ok: true };
  }

  @Get('/errors')
  getErrors(
    @GetUserFromRequest() user: User,
    @GetOrgFromRequest() org: OrgWithRole,
    @Query() query: ErrorLogQueryDto
  ) {
    return this._errorLogService.getErrors(
      this.viewer(user, org, query.scope),
      query
    );
  }

  @Get('/errors/export')
  async exportErrors(
    @GetUserFromRequest() user: User,
    @GetOrgFromRequest() org: OrgWithRole,
    @Query() query: ErrorLogQueryDto,
    @Res() res: Response
  ) {
    const text = await this._errorLogService.exportErrors(
      this.viewer(user, org, query.scope),
      query,
      org.name
    );
    sendExport(res, 'error-log', text);
  }

  // the ids were picked in the list, for an instance admin they can be of
  // any organization (scope "all" is ignored for everyone else)
  @Post('/errors/bulk')
  bulkErrors(
    @GetUserFromRequest() user: User,
    @GetOrgFromRequest() org: OrgWithRole,
    @Body() body: ErrorLogBulkDto
  ) {
    return this._errorLogService.bulkErrors(
      this.viewer(user, org, 'all'),
      body
    );
  }

  @Post('/errors/bulk-filter')
  bulkErrorsByFilter(
    @GetUserFromRequest() user: User,
    @GetOrgFromRequest() org: OrgWithRole,
    @Body() body: ErrorLogBulkFilterDto
  ) {
    return this._errorLogService.bulkErrorsByFilter(
      this.viewer(user, org, body.filters.scope),
      body
    );
  }
}

// The app reports its errors here when the session is gone (or before
// signing in), so it has no auth and is rate limited per IP
@ApiTags('Logs')
@Controller('/public/logs')
export class PublicLogsController {
  constructor(private _errorLogService: ErrorLogService) {}

  @Post('/client-error')
  @UseGuards(ThrottlerRealIpGuard)
  @Throttle({ default: { limit: 60, ttl: 600000 } })
  async reportClientError(
    @Req() req: Request,
    @Body() body: ClientErrorDto,
    @UserAgent() userAgent: string
  ) {
    await this._errorLogService.recordPublicClientError(
      body,
      req.cookies?.auth || (req.headers.auth as string),
      req.cookies?.showorg || (req.headers.showorg as string),
      userAgent
    );
    return { ok: true };
  }
}
