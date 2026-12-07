import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Organization, User } from '@prisma/client';
import { RealIP } from 'nestjs-real-ip';
import { GetOrgFromRequest } from '@gitroom/nestjs-libraries/user/org.from.request';
import { GetUserFromRequest } from '@gitroom/nestjs-libraries/user/user.from.request';
import { ThrottlerRealIpGuard } from '@gitroom/nestjs-libraries/throttler/throttler.provider';
import { ReviewLinksService } from '@gitroom/nestjs-libraries/database/prisma/review-links/review.links.service';
import {
  CreateReviewLinkDto,
  PostReviewDecisionDto,
  ReviewDecisionsQueryDto,
} from '@gitroom/nestjs-libraries/dtos/review-links/review.links.dto';

// The links the agency sends to its clients to approve the posts of a range
@ApiTags('Review Links')
@Controller('/review-links')
export class ReviewLinksController {
  constructor(private _reviewLinksService: ReviewLinksService) {}

  @Get('/')
  getLinks(@GetOrgFromRequest() org: Organization) {
    return this._reviewLinksService.getLinks(org.id);
  }

  // the decisions of the posts of the visible calendar range
  @Get('/decisions')
  getDecisions(
    @GetOrgFromRequest() org: Organization,
    @Query() query: ReviewDecisionsQueryDto
  ) {
    return this._reviewLinksService.getDecisions(org.id, query);
  }

  @Post('/')
  createLink(
    @GetOrgFromRequest() org: Organization,
    @GetUserFromRequest() user: User,
    @Body() body: CreateReviewLinkDto
  ) {
    return this._reviewLinksService.createLink(org.id, user.id, body);
  }

  @Delete('/:id')
  revokeLink(@GetOrgFromRequest() org: Organization, @Param('id') id: string) {
    return this._reviewLinksService.revokeLink(org.id, id);
  }
}

// The review page (/review/:token), opened by clients without an account
@ApiTags('Review Links')
@Controller('/public/review')
export class PublicReviewLinksController {
  constructor(private _reviewLinksService: ReviewLinksService) {}

  @Get('/:token')
  @UseGuards(ThrottlerRealIpGuard)
  @Throttle({ default: { limit: 120, ttl: 600000 } })
  getReview(@Param('token') token: string) {
    return this._reviewLinksService.getPublicReview(token);
  }

  @Post('/:token/:group')
  @UseGuards(ThrottlerRealIpGuard)
  @Throttle({ default: { limit: 60, ttl: 600000 } })
  addDecision(
    @Param('token') token: string,
    @Param('group') group: string,
    @Body() body: PostReviewDecisionDto,
    @RealIP() ip: string
  ) {
    return this._reviewLinksService.addDecision(token, group, body, ip);
  }
}
