import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags } from '@nestjs/swagger';
import { Organization } from '@prisma/client';
import { GetOrgFromRequest } from '@gitroom/nestjs-libraries/user/org.from.request';
import {
  CreativeViewer,
  GetCreativeViewer,
} from '@gitroom/nestjs-libraries/user/creative.member';
import { CreativeDesignsService } from '@gitroom/nestjs-libraries/database/prisma/creatives/creative.designs.service';
import {
  ClientBrandDto,
  CreateDesignDto,
} from '@gitroom/nestjs-libraries/dtos/creatives/creative.designs.dto';

// Graphics made with AI and the brand they follow. Like every route under
// /creatives, designers and content creators can call them
@ApiTags('Creatives')
@Controller('/creatives')
export class CreativeDesignsController {
  constructor(private _designsService: CreativeDesignsService) {}

  @Get('/designs/setup')
  getSetup() {
    return this._designsService.getSetup();
  }

  @Post('/designs')
  createDesign(
    @GetCreativeViewer() viewer: CreativeViewer,
    @GetOrgFromRequest() org: Organization,
    @Body() body: CreateDesignDto
  ) {
    return this._designsService.createDesign(viewer, org, body);
  }

  @Get('/designs/:id')
  getDesign(
    @GetCreativeViewer() viewer: CreativeViewer,
    @Param('id') id: string
  ) {
    return this._designsService.getDesign(viewer, id);
  }

  @Post('/designs/:id/save')
  saveDesign(
    @GetCreativeViewer() viewer: CreativeViewer,
    @Param('id') id: string
  ) {
    return this._designsService.saveDesign(viewer, id);
  }

  @Get('/clients/:id/brand')
  getBrand(
    @GetCreativeViewer() viewer: CreativeViewer,
    @Param('id') id: string
  ) {
    return this._designsService.getBrand(viewer, id);
  }

  @Put('/clients/:id/brand')
  updateBrand(
    @GetCreativeViewer() viewer: CreativeViewer,
    @Param('id') id: string,
    @Body() body: ClientBrandDto
  ) {
    return this._designsService.updateBrand(viewer, id, body);
  }

  @Post('/clients/:id/fonts')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } })
  )
  addFont(
    @GetCreativeViewer() viewer: CreativeViewer,
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File
  ) {
    return this._designsService.addFont(viewer, id, file);
  }

  @Delete('/clients/:id/fonts/:fontId')
  deleteFont(
    @GetCreativeViewer() viewer: CreativeViewer,
    @Param('id') id: string,
    @Param('fontId') fontId: string
  ) {
    return this._designsService.deleteFont(viewer, id, fontId);
  }
}
