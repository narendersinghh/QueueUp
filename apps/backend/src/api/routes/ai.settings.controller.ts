import {
  Body,
  Controller,
  Delete,
  Get,
  Post,
  HttpException,
  Put,
} from '@nestjs/common';
import { User } from '@prisma/client';
import { ApiTags } from '@nestjs/swagger';
import { GetUserFromRequest } from '@gitroom/nestjs-libraries/user/user.from.request';
import { InstanceSettingsService } from '@gitroom/nestjs-libraries/database/prisma/instance-settings/instance.settings.service';
import { OpenaiService } from '@gitroom/nestjs-libraries/openai/openai.service';
import {
  AiModelsDto,
  AiSettingsDto,
} from '@gitroom/nestjs-libraries/dtos/settings/ai.settings.dto';

// The AI service of the instance and its key, edited by the instance admin (see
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
        'Only the instance admin can edit the AI settings',
        403
      );
    }
  }

  @Get('/')
  async getAiSettings(@GetUserFromRequest() user: User) {
    await this.assertInstanceAdmin(user);
    return this._instanceSettingsService.getAiSettings();
  }

  // the models a key may use, before it is saved
  @Post('/models')
  async getModels(@GetUserFromRequest() user: User, @Body() body: AiModelsDto) {
    await this.assertInstanceAdmin(user);
    return this._openaiService.listModels(
      await this._instanceSettingsService.getAiConnectionFrom(
        body.images ? 'image' : 'text',
        body
      ),
      !!body.images
    );
  }

  @Put('/')
  async saveAiSettings(
    @GetUserFromRequest() user: User,
    @Body() body: AiSettingsDto
  ) {
    await this.assertInstanceAdmin(user);
    const connection = await this._instanceSettingsService.getAiConnectionFrom(
      'text',
      body
    );
    const problem = await this._openaiService.checkConnection(connection);
    if (problem) {
      throw new HttpException({ message: problem }, 400);
    }
    return this._instanceSettingsService.saveAiConnection('text', connection);
  }

  @Delete('/')
  async removeAiSettings(@GetUserFromRequest() user: User) {
    await this.assertInstanceAdmin(user);
    return this._instanceSettingsService.saveAiConnection('text', null);
  }

  // another model for the designs, checked like the one of the texts
  @Put('/designs')
  async saveDesignSettings(
    @GetUserFromRequest() user: User,
    @Body() body: AiSettingsDto
  ) {
    await this.assertInstanceAdmin(user);
    const connection = await this._instanceSettingsService.getAiConnectionFrom(
      'design',
      body
    );
    const problem = await this._openaiService.checkConnection(connection);
    if (problem) {
      throw new HttpException({ message: problem }, 400);
    }
    return this._instanceSettingsService.saveAiConnection('design', connection);
  }

  @Delete('/designs')
  async removeDesignSettings(@GetUserFromRequest() user: User) {
    await this.assertInstanceAdmin(user);
    return this._instanceSettingsService.saveAiConnection('design', null);
  }

  @Put('/images')
  async saveImageSettings(
    @GetUserFromRequest() user: User,
    @Body() body: AiSettingsDto
  ) {
    await this.assertInstanceAdmin(user);
    const connection = await this._instanceSettingsService.getAiConnectionFrom(
      'image',
      body
    );
    const problem = await this._openaiService.checkImageConnection(connection);
    if (problem) {
      throw new HttpException({ message: problem }, 400);
    }
    return this._instanceSettingsService.saveAiConnection('image', connection);
  }

  // makes a real one, the only way to see that the account may make them
  @Post('/images/test')
  async testImage(@GetUserFromRequest() user: User) {
    await this.assertInstanceAdmin(user);
    return {
      image: await this._openaiService.generateImage(
        'A small yellow paper plane flying over a deep blue background, simple flat illustration'
      ),
    };
  }

  @Delete('/images')
  async removeImageSettings(@GetUserFromRequest() user: User) {
    await this.assertInstanceAdmin(user);
    return this._instanceSettingsService.saveAiConnection('image', null);
  }
}
