import { Controller, Get, Req } from '@nestjs/common';
import { Request } from 'express';
import { GetUserFromRequest } from '@gitroom/nestjs-libraries/user/user.from.request';
import { Organization, User } from '@prisma/client';
import { GetOrgFromRequest } from '@gitroom/nestjs-libraries/user/org.from.request';
import {
  CreativeViewer,
  GetCreativeViewer,
} from '@gitroom/nestjs-libraries/user/creative.member';
import { NotificationService } from '@gitroom/nestjs-libraries/database/prisma/notifications/notification.service';
import { ApiTags } from '@nestjs/swagger';

@ApiTags('Notifications')
@Controller('/notifications')
export class NotificationsController {
  constructor(private _notificationsService: NotificationService) {}
  @Get('/')
  async mainPageList(
    @GetUserFromRequest() user: User,
    @GetOrgFromRequest() organization: Organization,
    @GetCreativeViewer() { creativeOnly }: CreativeViewer
  ) {
    return this._notificationsService.getMainPageCount(
      organization.id,
      user.id,
      creativeOnly
    );
  }

  @Get('/list')
  async notifications(
    @GetUserFromRequest() user: User,
    @GetOrgFromRequest() organization: Organization,
    @GetCreativeViewer() { creativeOnly }: CreativeViewer,
    @Req() req: Request
  ) {
    return this._notificationsService.getNotifications(
      organization.id,
      user.id,
      creativeOnly,
      // still new for the person themselves
      // @ts-ignore
      !req.viewedBy
    );
  }
}
