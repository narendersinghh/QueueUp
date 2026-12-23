import {
  Body,
  Controller,
  Delete,
  Get,
  HttpException,
  Put,
} from '@nestjs/common';
import { User } from '@prisma/client';
import { ApiTags } from '@nestjs/swagger';
import { GetUserFromRequest } from '@gitroom/nestjs-libraries/user/user.from.request';
import { InstanceSettingsService } from '@gitroom/nestjs-libraries/database/prisma/instance-settings/instance.settings.service';
import { OpenaiService } from '@gitroom/nestjs-libraries/openai/openai.service';
import { AiSettingsDto } from '@gitroom/nestjs-libraries/dtos/settings/ai.settings.dto';

// The OpenAI key of the instance, edited by the instance admin (see
// InstanceSettingsService.canManageInstance). The key is never sent back.
@ApiTags('AI settings')
@Controller('/ai-settings')
export class AiSettingsController {
  constructor(
    private _instanceSettingsService: InstanceSettingsService,
    private _openaiService: OpenaiService
  ) {}

  // not HttpForbiddenException: it answers 401 and signs the user out
  private async assertInstanceAdmin(user: User) {
    if (!(await this._instanceSettingsService.canManageInstance(user))) {
      throw new HttpException(
        'Only the instance admin can edit the AI key',
        403
      );
    }
  }

  @Get('/')
  async getAiSettings(@GetUserFromRequest() user: User) {
    await this.assertInstanceAdmin(user);
    return this._instanceSettingsService.getAiSettings();
  }

  @Put('/')
  async saveAiKey(
    @GetUserFromRequest() user: User,
    @Body() body: AiSettingsDto
  ) {
    await this.assertInstanceAdmin(user);
    const problem = await this._openaiService.checkKey(body.key);
    if (problem) {
      throw new HttpException({ message: problem }, 400);
    }
    return this._instanceSettingsService.saveAiKey(body.key);
  }

  @Delete('/')
  async removeAiKey(@GetUserFromRequest() user: User) {
    await this.assertInstanceAdmin(user);
    return this._instanceSettingsService.saveAiKey(null);
  }
}
