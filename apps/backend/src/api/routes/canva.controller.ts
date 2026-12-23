import {
  Body,
  Controller,
  Delete,
  Get,
  HttpException,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { Organization, User } from '@prisma/client';
import { ApiTags } from '@nestjs/swagger';
import { GetOrgFromRequest } from '@gitroom/nestjs-libraries/user/org.from.request';
import { GetUserFromRequest } from '@gitroom/nestjs-libraries/user/user.from.request';
import { InstanceSettingsService } from '@gitroom/nestjs-libraries/database/prisma/instance-settings/instance.settings.service';
import { CanvaService } from '@gitroom/nestjs-libraries/database/prisma/canva/canva.service';
import {
  CanvaCallbackDto,
  CanvaDesignsDto,
  CanvaExportDto,
  CanvaExportIdDto,
  CanvaSettingsDto,
  CreateCanvaDesignDto,
} from '@gitroom/nestjs-libraries/dtos/canva/canva.dto';

// Designs from Canva: the instance admin sets up the Canva app, every member
// connects their own account
@ApiTags('Canva')
@Controller('/canva')
export class CanvaController {
  constructor(
    private _instanceSettingsService: InstanceSettingsService,
    private _canvaService: CanvaService
  ) {}

  // not HttpForbiddenException: it answers 401 and signs the user out
  private async assertInstanceAdmin(user: User) {
    if (!(await this._instanceSettingsService.canManageInstance(user))) {
      throw new HttpException('Only the instance admin can set up Canva', 403);
    }
  }

  @Get('/')
  getStatus(@GetUserFromRequest() user: User) {
    return this._canvaService.getStatus(user);
  }

  @Get('/settings')
  async getSettings(@GetUserFromRequest() user: User) {
    await this.assertInstanceAdmin(user);
    return this._canvaService.getSettings();
  }

  @Put('/settings')
  async saveSettings(
    @GetUserFromRequest() user: User,
    @Body() body: CanvaSettingsDto
  ) {
    await this.assertInstanceAdmin(user);
    return this._canvaService.saveSettings(body);
  }

  @Delete('/settings')
  async removeSettings(@GetUserFromRequest() user: User) {
    await this.assertInstanceAdmin(user);
    return this._canvaService.removeSettings();
  }

  @Post('/connect')
  connect(@GetUserFromRequest() user: User) {
    return this._canvaService.connect(user.id);
  }

  @Post('/callback')
  callback(@GetUserFromRequest() user: User, @Body() body: CanvaCallbackDto) {
    return this._canvaService.callback(user.id, body);
  }

  @Delete('/connection')
  disconnect(@GetUserFromRequest() user: User) {
    return this._canvaService.disconnect(user.id);
  }

  @Get('/designs')
  getDesigns(
    @GetUserFromRequest() user: User,
    @Query() query: CanvaDesignsDto
  ) {
    return this._canvaService.getDesigns(user.id, query);
  }

  @Post('/designs')
  createDesign(
    @GetUserFromRequest() user: User,
    @Body() body: CreateCanvaDesignDto
  ) {
    return this._canvaService.createDesign(user.id, body);
  }

  @Post('/exports')
  startExport(@GetUserFromRequest() user: User, @Body() body: CanvaExportDto) {
    return this._canvaService.startExport(user.id, body);
  }

  @Get('/exports/:id')
  getExport(
    @GetUserFromRequest() user: User,
    @Param() { id }: CanvaExportIdDto
  ) {
    return this._canvaService.getExport(user.id, id);
  }

  @Post('/exports/:id/import')
  importExport(
    @GetOrgFromRequest() org: Organization,
    @GetUserFromRequest() user: User,
    @Param() { id }: CanvaExportIdDto
  ) {
    return this._canvaService.importExport(org.id, user.id, id);
  }
}
