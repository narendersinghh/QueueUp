import { Body, Controller, Get, HttpException, Put } from '@nestjs/common';
import { User } from '@prisma/client';
import { ApiTags } from '@nestjs/swagger';
import { GetUserFromRequest } from '@gitroom/nestjs-libraries/user/user.from.request';
import { InstanceSettingsService } from '@gitroom/nestjs-libraries/database/prisma/instance-settings/instance.settings.service';
import { LegalPagesDto } from '@gitroom/nestjs-libraries/dtos/legal/legal.pages.dto';

// The policy pages of the instance, edited by the instance admin (see
// InstanceSettingsService.canManageInstance)
@ApiTags('Legal')
@Controller('/legal')
export class LegalController {
  constructor(private _instanceSettingsService: InstanceSettingsService) {}

  // not HttpForbiddenException: it answers 401 and signs the user out
  private async assertInstanceAdmin(user: User) {
    if (!(await this._instanceSettingsService.canManageInstance(user))) {
      throw new HttpException(
        'Only the instance admin can edit the legal pages',
        403
      );
    }
  }

  @Get('/')
  async getLegalPages(@GetUserFromRequest() user: User) {
    await this.assertInstanceAdmin(user);
    return this._instanceSettingsService.getLegalPages();
  }

  @Put('/')
  async saveLegalPages(
    @GetUserFromRequest() user: User,
    @Body() body: LegalPagesDto
  ) {
    await this.assertInstanceAdmin(user);
    return this._instanceSettingsService.saveLegalPages(body);
  }
}

// Read by the public /legal/* pages, which platform reviewers open signed out
@ApiTags('Legal')
@Controller('/public/legal')
export class PublicLegalController {
  constructor(private _instanceSettingsService: InstanceSettingsService) {}

  @Get('/')
  getLegalPages() {
    return this._instanceSettingsService.getLegalPages();
  }
}
