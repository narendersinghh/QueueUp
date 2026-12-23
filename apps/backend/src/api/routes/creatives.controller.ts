import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { RealIP } from 'nestjs-real-ip';
import { ThrottlerRealIpGuard } from '@gitroom/nestjs-libraries/throttler/throttler.provider';
import {
  CreativeViewer,
  GetCreativeViewer,
} from '@gitroom/nestjs-libraries/user/creative.member';
import { CreativesService } from '@gitroom/nestjs-libraries/database/prisma/creatives/creatives.service';
import {
  ApproveCreativeDto,
  ClientApproveDto,
  ClientChangesDto,
  CreateCreativeDto,
  CreativeChangesDto,
  CreativeClientDto,
  CreativeCommentDto,
  CreativeRequestsDto,
  CreativeScheduledDto,
  CreativeSendDto,
  CreativesQueryDto,
  CreativesSettingsDto,
  CreativeVersionDto,
  UpdateCreativeDto,
} from '@gitroom/nestjs-libraries/dtos/creatives/creatives.dto';

// Graphic designers and content creators can call every route here, what each
// of them can see and do is up to the service
@ApiTags('Creatives')
@Controller('/creatives')
export class CreativesController {
  constructor(private _creativesService: CreativesService) {}

  @Get('/')
  getCreatives(
    @GetCreativeViewer() viewer: CreativeViewer,
    @Query() query: CreativesQueryDto
  ) {
    return this._creativesService.getCreatives(viewer, query);
  }

  @Post('/')
  createCreative(
    @GetCreativeViewer() viewer: CreativeViewer,
    @Body() body: CreateCreativeDto
  ) {
    return this._creativesService.createCreative(viewer, body);
  }

  // declared before '/:id', which would catch them otherwise
  @Get('/clients')
  getClients(@GetCreativeViewer() viewer: CreativeViewer) {
    return this._creativesService.getClients(viewer);
  }

  @Put('/clients/:id')
  updateClient(
    @GetCreativeViewer() viewer: CreativeViewer,
    @Param('id') id: string,
    @Body() body: CreativeClientDto
  ) {
    return this._creativesService.updateClient(viewer, id, body);
  }

  // the link to the page where the client approves
  @Get('/clients/:id/link')
  getClientLink(
    @GetCreativeViewer() viewer: CreativeViewer,
    @Param('id') id: string
  ) {
    return this._creativesService.getClientLink(viewer, id);
  }

  @Post('/clients/:id/link')
  createClientLink(
    @GetCreativeViewer() viewer: CreativeViewer,
    @Param('id') id: string
  ) {
    return this._creativesService.createClientLink(viewer, id);
  }

  @Delete('/clients/:id/link')
  revokeClientLink(
    @GetCreativeViewer() viewer: CreativeViewer,
    @Param('id') id: string
  ) {
    return this._creativesService.revokeClientLink(viewer, id);
  }

  // the files of a creative are deleted some time after its last change
  @Get('/settings')
  getSettings(@GetCreativeViewer() viewer: CreativeViewer) {
    return this._creativesService.getSettings(viewer);
  }

  @Put('/settings')
  updateSettings(
    @GetCreativeViewer() viewer: CreativeViewer,
    @Body() body: CreativesSettingsDto
  ) {
    return this._creativesService.updateSettings(viewer, body.retentionDays);
  }

  // many at once, from a content calendar
  @Post('/requests')
  createRequests(
    @GetCreativeViewer() viewer: CreativeViewer,
    @Body() body: CreativeRequestsDto
  ) {
    return this._creativesService.createRequests(viewer, body.requests);
  }

  @Get('/people')
  getPeople(@GetCreativeViewer() viewer: CreativeViewer) {
    return this._creativesService.getPeople(viewer);
  }

  @Get('/:id')
  getCreative(
    @GetCreativeViewer() viewer: CreativeViewer,
    @Param('id') id: string
  ) {
    return this._creativesService.getCreative(viewer, id);
  }

  @Put('/:id')
  updateCreative(
    @GetCreativeViewer() viewer: CreativeViewer,
    @Param('id') id: string,
    @Body() body: UpdateCreativeDto
  ) {
    return this._creativesService.updateCreative(viewer, id, body);
  }

  @Delete('/:id')
  deleteCreative(
    @GetCreativeViewer() viewer: CreativeViewer,
    @Param('id') id: string
  ) {
    return this._creativesService.deleteCreative(viewer, id);
  }

  @Post('/:id/versions')
  addVersion(
    @GetCreativeViewer() viewer: CreativeViewer,
    @Param('id') id: string,
    @Body() body: CreativeVersionDto
  ) {
    return this._creativesService.addVersion(viewer, id, body);
  }

  @Post('/:id/versions/:number/restore')
  restoreVersion(
    @GetCreativeViewer() viewer: CreativeViewer,
    @Param('id') id: string,
    @Param('number', ParseIntPipe) number: number
  ) {
    return this._creativesService.restoreVersion(viewer, id, number);
  }

  @Post('/:id/comments')
  addComment(
    @GetCreativeViewer() viewer: CreativeViewer,
    @Param('id') id: string,
    @Body() body: CreativeCommentDto
  ) {
    return this._creativesService.addComment(viewer, id, body);
  }

  @Post('/:id/comments/:eventId/resolve')
  resolveComment(
    @GetCreativeViewer() viewer: CreativeViewer,
    @Param('id') id: string,
    @Param('eventId') eventId: string
  ) {
    return this._creativesService.resolveComment(viewer, id, eventId);
  }

  @Post('/:id/changes')
  requestChanges(
    @GetCreativeViewer() viewer: CreativeViewer,
    @Param('id') id: string,
    @Body() body: CreativeChangesDto
  ) {
    return this._creativesService.requestChanges(viewer, id, body);
  }

  @Post('/:id/approve')
  approve(
    @GetCreativeViewer() viewer: CreativeViewer,
    @Param('id') id: string,
    @Body() body: ApproveCreativeDto
  ) {
    return this._creativesService.approve(viewer, id, body);
  }

  @Post('/:id/send')
  sendToClient(
    @GetCreativeViewer() viewer: CreativeViewer,
    @Param('id') id: string,
    @Body() body: CreativeSendDto
  ) {
    return this._creativesService.sendToClient(viewer, id, body);
  }

  @Post('/:id/scheduled')
  scheduled(
    @GetCreativeViewer() viewer: CreativeViewer,
    @Param('id') id: string,
    @Body() body: CreativeScheduledDto
  ) {
    return this._creativesService.scheduled(viewer, id, body.postId);
  }

  @Post('/:id/reopen')
  reopen(@GetCreativeViewer() viewer: CreativeViewer, @Param('id') id: string) {
    return this._creativesService.reopen(viewer, id);
  }
}

// The client's page (/review/creatives/:token), opened without an account
@ApiTags('Creatives')
@Controller('/public/creatives-review')
export class PublicCreativesController {
  constructor(private _creativesService: CreativesService) {}

  @Get('/:token')
  @UseGuards(ThrottlerRealIpGuard)
  @Throttle({ default: { limit: 120, ttl: 600000 } })
  getClientPage(@Param('token') token: string) {
    return this._creativesService.getClientPage(token);
  }

  @Post('/:token/:id/approve')
  @UseGuards(ThrottlerRealIpGuard)
  @Throttle({ default: { limit: 60, ttl: 600000 } })
  approve(
    @Param('token') token: string,
    @Param('id') id: string,
    @Body() body: ClientApproveDto,
    @RealIP() ip: string
  ) {
    return this._creativesService.clientApprove(token, id, body, ip);
  }

  @Post('/:token/:id/changes')
  @UseGuards(ThrottlerRealIpGuard)
  @Throttle({ default: { limit: 60, ttl: 600000 } })
  requestChanges(
    @Param('token') token: string,
    @Param('id') id: string,
    @Body() body: ClientChangesDto,
    @RealIP() ip: string
  ) {
    return this._creativesService.clientRequestChanges(token, id, body, ip);
  }
}
