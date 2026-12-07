import { Controller, Get, HttpException } from '@nestjs/common';
import { User } from '@prisma/client';
import { ApiTags } from '@nestjs/swagger';
import { GetUserFromRequest } from '@gitroom/nestjs-libraries/user/user.from.request';
import { InstanceSettingsService } from '@gitroom/nestjs-libraries/database/prisma/instance-settings/instance.settings.service';
import { IntegrationManager } from '@gitroom/nestjs-libraries/integrations/integration.manager';
import { IntegrationService } from '@gitroom/nestjs-libraries/database/prisma/integrations/integration.service';

// Which platforms the server has the keys for, only for the instance admin
// (see InstanceSettingsService.canManageInstance). Booleans and env names,
// never their values
@ApiTags('Setup check')
@Controller('/setup-check')
export class SetupCheckController {
  constructor(
    private _instanceSettingsService: InstanceSettingsService,
    private _integrationManager: IntegrationManager,
    private _integrationService: IntegrationService
  ) {}

  // not HttpForbiddenException: it answers 401 and signs the user out
  private async assertInstanceAdmin(user: User) {
    if (!(await this._instanceSettingsService.canManageInstance(user))) {
      throw new HttpException(
        'Only the instance admin can see the setup check',
        403
      );
    }
  }

  @Get('/')
  async getSetupCheck(@GetUserFromRequest() user: User) {
    await this.assertInstanceAdmin(user);
    return { providers: this._integrationManager.getSetupCheck() };
  }

  // Credits, rate limits and quotas: asks the platforms, so it is loaded
  // after the check itself
  @Get('/usage')
  async getUsage(@GetUserFromRequest() user: User) {
    await this.assertInstanceAdmin(user);
    return this._integrationService.getAppUsage();
  }
}
