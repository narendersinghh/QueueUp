import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { GetOrgFromRequest } from '@gitroom/nestjs-libraries/user/org.from.request';
import { Organization } from '@prisma/client';
import { ApiTags } from '@nestjs/swagger';
import { HashtagGroupService } from '@gitroom/nestjs-libraries/database/prisma/hashtag-groups/hashtag.group.service';
import {
  HashtagGroupDto,
  HashtagGroupListDto,
} from '@gitroom/nestjs-libraries/dtos/hashtag-groups/hashtag.group.dto';

@ApiTags('Hashtag Groups')
@Controller('/hashtag-groups')
export class HashtagGroupsController {
  constructor(private _hashtagGroupService: HashtagGroupService) {}

  @Get('/')
  getHashtagGroups(
    @GetOrgFromRequest() org: Organization,
    @Query() query: HashtagGroupListDto
  ) {
    return this._hashtagGroupService.getHashtagGroups(org.id, query.customer);
  }

  @Post('/')
  createHashtagGroup(
    @GetOrgFromRequest() org: Organization,
    @Body() body: HashtagGroupDto
  ) {
    return this._hashtagGroupService.createOrUpdateHashtagGroup(org.id, body);
  }

  @Put('/:id')
  updateHashtagGroup(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string,
    @Body() body: HashtagGroupDto
  ) {
    return this._hashtagGroupService.createOrUpdateHashtagGroup(
      org.id,
      body,
      id
    );
  }

  @Delete('/:id')
  deleteHashtagGroup(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string
  ) {
    return this._hashtagGroupService.deleteHashtagGroup(org.id, id);
  }
}
