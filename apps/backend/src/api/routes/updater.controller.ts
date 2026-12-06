import {
  Body,
  Controller,
  Get,
  HttpException,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { User } from '@prisma/client';
import { ApiTags } from '@nestjs/swagger';
import { GetUserFromRequest } from '@gitroom/nestjs-libraries/user/user.from.request';
import { InstanceSettingsService } from '@gitroom/nestjs-libraries/database/prisma/instance-settings/instance.settings.service';
import { UpdaterService } from '@gitroom/nestjs-libraries/services/updater/updater.service';
import {
  UpdaterSettingsDto,
  UpdaterStatusDto,
} from '@gitroom/nestjs-libraries/dtos/updater/updater.settings.dto';

// Updates of the whole instance, only for the instance admin (see
// InstanceSettingsService.canManageInstance)
@ApiTags('Updater')
@Controller('/updater')
export class UpdaterController {
  constructor(
    private _instanceSettingsService: InstanceSettingsService,
    private _updaterService: UpdaterService
  ) {}

  // not HttpForbiddenException: it answers 401 and signs the user out
  private async assertInstanceAdmin(user: User) {
    if (!(await this._instanceSettingsService.canManageInstance(user))) {
      throw new HttpException(
        'Only the instance admin can manage updates',
        403
      );
    }
  }

  @Get('/access')
  async getAccess(@GetUserFromRequest() user: User) {
    return {
      allowed: await this._instanceSettingsService.canManageInstance(user),
    };
  }

  @Get('/version')
  async getVersion(@GetUserFromRequest() user: User) {
    await this.assertInstanceAdmin(user);
    return this._updaterService.getRunningVersion();
  }

  @Get('/settings')
  async getSettings(@GetUserFromRequest() user: User) {
    await this.assertInstanceAdmin(user);
    return this._updaterService.getSettings();
  }

  @Put('/settings')
  async saveSettings(
    @GetUserFromRequest() user: User,
    @Body() body: UpdaterSettingsDto
  ) {
    await this.assertInstanceAdmin(user);
    await this._instanceSettingsService.saveUpdaterSettings(
      {
        repo: body.repo,
        mode: body.mode,
        branch: body.branch,
        includePrereleases: body.includePrereleases,
        autoCheck: body.autoCheck,
      },
      body.removeToken ? null : body.token || undefined
    );
    return this._updaterService.getSettings();
  }

  @Get('/status')
  async getStatus(
    @GetUserFromRequest() user: User,
    @Query() query: UpdaterStatusDto
  ) {
    await this.assertInstanceAdmin(user);
    return this._updaterService.getStatus(
      query.refresh === '1' || query.refresh === 'true'
    );
  }

  @Post('/update')
  async update(@GetUserFromRequest() user: User) {
    await this.assertInstanceAdmin(user);
    return this._updaterService.update();
  }

  @Post('/build')
  async build(@GetUserFromRequest() user: User) {
    await this.assertInstanceAdmin(user);
    return this._updaterService.build();
  }
}
