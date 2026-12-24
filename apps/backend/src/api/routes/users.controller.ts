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
  Req,
  Res,
} from '@nestjs/common';
import { GetUserFromRequest } from '@gitroom/nestjs-libraries/user/user.from.request';
import { sign } from 'jsonwebtoken';
import { Organization, User } from '@prisma/client';
import { SubscriptionService } from '@gitroom/nestjs-libraries/database/prisma/subscriptions/subscription.service';
import { GetOrgFromRequest } from '@gitroom/nestjs-libraries/user/org.from.request';
import {
  CreativeViewer,
  GetCreativeViewer,
} from '@gitroom/nestjs-libraries/user/creative.member';
import { PaymentService } from '@gitroom/nestjs-libraries/services/payment/payment.service';
import { Response, Request } from 'express';
import { AuthService } from '@gitroom/backend/services/auth/auth.service';
import { AuthService as AuthChecker } from '@gitroom/helpers/auth/auth.service';
import { OrganizationService } from '@gitroom/nestjs-libraries/database/prisma/organizations/organization.service';
import { CheckPolicies } from '@gitroom/backend/services/auth/permissions/permissions.ability';
import { getCookieUrlFromDomain } from '@gitroom/helpers/subdomain/subdomain.management';
import { pricing } from '@gitroom/nestjs-libraries/database/prisma/subscriptions/pricing';
import { ApiTags } from '@nestjs/swagger';
import { UsersService } from '@gitroom/nestjs-libraries/database/prisma/users/users.service';
import { UserDetailDto } from '@gitroom/nestjs-libraries/dtos/users/user.details.dto';
import { EmailNotificationsDto } from '@gitroom/nestjs-libraries/dtos/users/email-notifications.dto';
import { ChangePasswordDto } from '@gitroom/nestjs-libraries/dtos/users/change.password.dto';
import {
  ChangeEmailDto,
  ConfirmEmailDto,
} from '@gitroom/nestjs-libraries/dtos/users/change.email.dto';
import { TimezoneDto } from '@gitroom/nestjs-libraries/dtos/users/timezone.dto';
import { OrganizationNameDto } from '@gitroom/nestjs-libraries/dtos/organizations/organization.name.dto';
import { OrganizationLogoDto } from '@gitroom/nestjs-libraries/dtos/organizations/organization.logo.dto';
import { InstanceSettingsService } from '@gitroom/nestjs-libraries/database/prisma/instance-settings/instance.settings.service';
import { HttpForbiddenException } from '@gitroom/nestjs-libraries/services/exception.filter';
import { RealIP } from 'nestjs-real-ip';
import { UserAgent } from '@gitroom/nestjs-libraries/user/user.agent';
import { TrackEnum } from '@gitroom/nestjs-libraries/user/track.enum';
import { TrackService } from '@gitroom/nestjs-libraries/track/track.service';
import { applyTrackCookies } from '@gitroom/nestjs-libraries/track/track.cookies';
import {
  AuthorizationActions,
  Sections,
} from '@gitroom/backend/services/auth/permissions/permission.exception.class';

@ApiTags('User')
@Controller('/user')
export class UsersController {
  constructor(
    private _subscriptionService: SubscriptionService,
    private _paymentService: PaymentService,
    private _authService: AuthService,
    private _orgService: OrganizationService,
    private _userService: UsersService,
    private _trackService: TrackService,
    private _instanceSettingsService: InstanceSettingsService
  ) {}

  // not HttpForbiddenException: it answers 401 and signs the user out
  private async assertInstanceAdmin(user: User) {
    if (!(await this._instanceSettingsService.canManageInstance(user))) {
      throw new HttpException(
        'Only the instance admin can add or delete workspaces',
        403
      );
    }
  }

  @Get('/chatbase-token')
  async getChatbaseToken(
    @GetUserFromRequest() user: User,
    @GetOrgFromRequest() organization: Organization
  ) {
    if (!process.env.CHATBASE_TOKEN) {
      throw new HttpException('Chatbase SSO is not configured', 400);
    }

    const token = sign(
      {
        user_id: organization.id,
        email: user.email,
        ...(organization.paymentId
          ? {
              stripe_accounts: [
                {
                  label: organization.name,
                  stripe_id: organization.paymentId,
                },
              ],
            }
          : {}),
      },
      process.env.CHATBASE_TOKEN,
      { expiresIn: '1h' }
    );

    return { token };
  }

  @Get('/self')
  async getSelf(
    @GetUserFromRequest() user: User,
    @GetOrgFromRequest() organization: Organization,
    @GetCreativeViewer() { creativeOnly }: CreativeViewer,
    @Req() req: Request
  ) {
    if (!organization) {
      throw new HttpForbiddenException();
    }

    const impersonate = req.cookies.impersonate || req.headers.impersonate;
    // @ts-ignore
    const viewedBy = req.viewedBy?.name || null;
    // @ts-ignore
    return {
      ...user,
      // where and how they sign in is not for who views the app as them
      ...(viewedBy
        ? { ip: null, agent: null, account: null, providerId: null }
        : {}),
      orgId: organization.id,
      totalChannels: !process.env.STRIPE_PUBLISHABLE_KEY
        ? 10000
        : // @ts-ignore
          organization?.subscription?.totalChannels || pricing.FREE.channel,
      tier:
        // @ts-ignore
        organization?.subscription?.subscriptionTier ||
        (!process.env.STRIPE_PUBLISHABLE_KEY ? 'ULTIMATE' : 'FREE'),
      // @ts-ignore
      role: organization?.users[0]?.role,
      // @ts-ignore
      teamRoles: organization?.users[0]?.teamRoles || [],
      creativeOnly,
      // @ts-ignore
      isLifetime: !!organization?.subscription?.isLifetime,
      admin: !!user.isSuperAdmin,
      impersonate: !!impersonate,
      viewedBy,
      isTrailing: !process.env.STRIPE_PUBLISHABLE_KEY
        ? false
        : organization?.isTrailing,
      allowTrial: organization?.allowTrial,
      streakSince: organization?.streakSince || null,
      publicApi:
        // @ts-ignore
        organization?.users[0]?.role === 'SUPERADMIN' ||
        // @ts-ignore
        organization?.users[0]?.role === 'ADMIN'
          ? organization?.apiKey
          : '',
    };
  }

  @Get('/personal')
  async getPersonalInformation(@GetUserFromRequest() user: User) {
    return this._userService.getPersonal(user.id);
  }

  @Get('/impersonate')
  async getImpersonate(
    @GetUserFromRequest() user: User,
    @Query('name') name: string
  ) {
    if (!user.isSuperAdmin) {
      throw new HttpException('Unauthorized', 400);
    }

    return this._userService.getImpersonateUser(name);
  }

  @Post('/impersonate')
  async setImpersonate(
    @GetUserFromRequest() user: User,
    @Body('id') id: string,
    @Res({ passthrough: true }) response: Response
  ) {
    if (!user.isSuperAdmin) {
      throw new HttpException('Unauthorized', 400);
    }

    response.cookie('impersonate', id, {
      domain: getCookieUrlFromDomain(process.env.FRONTEND_URL!),
      ...(!process.env.NOT_SECURED
        ? {
            secure: true,
            httpOnly: true,
            sameSite: 'none',
          }
        : {}),
      expires: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365),
    });

    if (process.env.NOT_SECURED) {
      response.header('impersonate', id);
    }
  }

  // The app as a member of the own workspace sees it, without an id the own
  // view again
  @Post('/view-as')
  async viewAs(
    @GetOrgFromRequest() organization: Organization,
    @Body('id') id: string | null,
    @Req() req: Request,
    @Res({ passthrough: true }) response: Response
  ) {
    if (id) {
      const member =
        !req.cookies.impersonate &&
        !req.headers.impersonate &&
        (await this._orgService.getMemberToView(organization, id));
      if (
        !member ||
        (await this._instanceSettingsService.canManageInstance(member.user))
      ) {
        throw new HttpException('You cannot view the app as this person', 403);
      }
    }

    // a session cookie: closing the browser ends it too
    response.cookie('viewas', id || '', {
      domain: getCookieUrlFromDomain(process.env.FRONTEND_URL!),
      ...(!process.env.NOT_SECURED
        ? {
            secure: true,
            httpOnly: true,
            sameSite: 'none',
          }
        : {}),
      ...(id ? {} : { maxAge: -1, expires: new Date(0) }),
    });

    return { id: id || null };
  }

  @Post('/switch')
  async switchUser(
    @GetUserFromRequest() user: User,
    @Body('id') id: string,
    @Req() req: Request
  ) {
    if (!user.isSuperAdmin) {
      throw new HttpException('Unauthorized', 400);
    }

    // `user` is the impersonated account, so the admin id comes from the token.
    // Require an active impersonation session and never allow the admin's own
    // account in the swap — either would trade away the admin's login.
    const adminId = this.getRequestUserId(req);
    if (
      !id ||
      !adminId ||
      id === user.id ||
      adminId === user.id ||
      adminId === id
    ) {
      throw new HttpException('Invalid user to switch to', 400);
    }

    const { kept, switched } = await this._userService.switchUser(
      user.id,
      id,
      adminId
    );

    await this._paymentService.syncCustomerEmailsAfterSwitch([kept, switched]);

    return { success: true };
  }

  private getRequestUserId(req: Request): string | null {
    try {
      const auth = (req.headers.auth as string) || req.cookies?.auth;
      const payload = AuthChecker.verifyJWT(auth) as { id?: string } | null;
      return payload?.id || null;
    } catch {
      return null;
    }
  }

  @Post('/personal')
  async changePersonal(
    @GetUserFromRequest() user: User,
    @Body() body: UserDetailDto
  ) {
    return this._userService.changePersonal(user.id, body);
  }

  // the admin who impersonates someone does not know their password either
  private assertNotImpersonating(req: Request) {
    if (req.cookies.impersonate || req.headers.impersonate) {
      throw new HttpException('Not possible while impersonating', 400);
    }
  }

  @Post('/password')
  async changePassword(
    @GetUserFromRequest() user: User,
    @Body() body: ChangePasswordDto,
    @Req() req: Request
  ) {
    this.assertNotImpersonating(req);
    try {
      await this._authService.changePassword(user.id, body);
      return { changed: true };
    } catch (err: any) {
      throw new HttpException(err.message, 400);
    }
  }

  @Post('/email')
  async changeEmail(
    @GetUserFromRequest() user: User,
    @Body() body: ChangeEmailDto,
    @Req() req: Request
  ) {
    this.assertNotImpersonating(req);
    try {
      return await this._authService.changeEmail(user.id, body);
    } catch (err: any) {
      throw new HttpException(err.message, 400);
    }
  }

  @Post('/email/confirm')
  async confirmEmail(
    @GetUserFromRequest() user: User,
    @Body() body: ConfirmEmailDto,
    @Req() req: Request
  ) {
    this.assertNotImpersonating(req);
    try {
      return await this._authService.confirmEmail(user.id, body.code);
    } catch (err: any) {
      throw new HttpException(err.message, 400);
    }
  }

  @Get('/email-notifications')
  async getEmailNotifications(@GetUserFromRequest() user: User) {
    return this._userService.getEmailNotifications(user.id);
  }

  @Post('/email-notifications')
  async updateEmailNotifications(
    @GetUserFromRequest() user: User,
    @Body() body: EmailNotificationsDto
  ) {
    return this._userService.updateEmailNotifications(user.id, body);
  }

  @Post('/timezone')
  async updateTimezone(
    @GetUserFromRequest() user: User,
    @Body() body: TimezoneDto
  ) {
    return this._userService.updateTimezone(user.id, body);
  }

  @Post('/api-key/rotate')
  @CheckPolicies([AuthorizationActions.Create, Sections.ADMIN])
  async rotateApiKey(@GetOrgFromRequest() organization: Organization) {
    return this._orgService.rotateApiKey(organization);
  }

  @Get('/subscription')
  @CheckPolicies([AuthorizationActions.Create, Sections.ADMIN])
  async getSubscription(@GetOrgFromRequest() organization: Organization) {
    const subscription = await this._paymentService.getSubscription(
      organization.id
    );

    return subscription ? { subscription } : { subscription: undefined };
  }

  @Get('/subscription/tiers')
  @CheckPolicies([AuthorizationActions.Create, Sections.ADMIN])
  async tiers() {
    return this._paymentService.getDefaultProvider('web').getPackages();
  }

  @Post('/join-org')
  async joinOrg(
    @GetUserFromRequest() user: User,
    @Body('org') org: string,
    @Req() req: Request,
    @Res({ passthrough: true }) response: Response
  ) {
    if (req.cookies.impersonate || req.headers.impersonate) {
      throw new HttpException('You cannot join while impersonating', 400);
    }

    const invite = await this._authService.getInviteFromCookie(org);
    const joined =
      !!invite && (await this._orgService.joinByInvite(user, invite));
    if (!joined) {
      return {
        id: null as string | null,
        message:
          invite && !this._orgService.isInviteFor(invite, user.email)
            ? `This invitation is for ${invite.email}`
            : 'This invitation does not work anymore. Ask for a new invitation',
      };
    }

    this.selectOrg(joined.organizationId, response);
    return { id: joined.organizationId };
  }

  @Get('/organizations')
  async getOrgs(
    @GetUserFromRequest() user: User,
    @GetOrgFromRequest() organization: Organization,
    @Req() req: Request
  ) {
    const workspaces = await this._orgService.getWorkspaces(user.id);
    // the other workspaces of a person are not for who views the app as them
    // @ts-ignore
    return req.viewedBy
      ? workspaces.filter((p) => p.id === organization.id)
      : workspaces;
  }

  @Post('/organizations')
  async createOrg(
    @GetUserFromRequest() user: User,
    @Body() body: OrganizationNameDto,
    @Req() req: Request
  ) {
    await this.assertInstanceAdmin(user);
    // it would belong to the impersonated user
    if (req.cookies.impersonate || req.headers.impersonate) {
      throw new HttpException(
        'You cannot add a workspace while impersonating',
        400
      );
    }

    return this._orgService.createOrganization(user.id, body.name);
  }

  @Put('/organizations/current')
  @CheckPolicies([AuthorizationActions.Create, Sections.ADMIN])
  async renameOrg(
    @GetOrgFromRequest() organization: Organization,
    @Body() body: OrganizationNameDto
  ) {
    return this._orgService.renameOrganization(organization, body.name);
  }

  @Get('/organizations/current/logo')
  async getOrgLogo(@GetOrgFromRequest() organization: Organization) {
    return this._orgService.getLogo(organization.id);
  }

  @Put('/organizations/current/logo')
  @CheckPolicies([AuthorizationActions.Create, Sections.ADMIN])
  async setOrgLogo(
    @GetOrgFromRequest() organization: Organization,
    @Body() body: OrganizationLogoDto
  ) {
    return this._orgService.setLogo(organization, body.mediaId || null);
  }

  @Delete('/organizations/:id')
  async deleteOrg(
    @GetUserFromRequest() user: User,
    @GetOrgFromRequest() organization: Organization,
    @Param('id') id: string,
    @Req() req: Request
  ) {
    await this.assertInstanceAdmin(user);
    if (req.cookies.impersonate || req.headers.impersonate) {
      throw new HttpException(
        'You cannot delete a workspace while impersonating',
        400
      );
    }

    return this._orgService.deleteOrganization(user.id, organization.id, id);
  }

  @Post('/change-org')
  changeOrg(
    @Body('id') id: string,
    @Res({ passthrough: true }) response: Response
  ) {
    this.selectOrg(id, response);
    response.status(200).send();
  }

  private selectOrg(id: string, response: Response) {
    response.cookie('showorg', id, {
      domain: getCookieUrlFromDomain(process.env.FRONTEND_URL!),
      ...(!process.env.NOT_SECURED
        ? {
            secure: true,
            httpOnly: true,
            sameSite: 'none',
          }
        : {}),
      expires: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365),
    });

    if (process.env.NOT_SECURED) {
      response.header('showorg', id);
    }
  }

  @Get('/delete-account-info')
  getDeleteAccountInfo(@GetUserFromRequest() user: User) {
    return this._userService.getDeleteAccountInfo(user.id);
  }

  @Post('/delete-account')
  async deleteAccount(
    @GetUserFromRequest() user: User,
    @Req() req: Request,
    @Res({ passthrough: true }) response: Response
  ) {
    const impersonate = req.cookies.impersonate || req.headers.impersonate;
    if (impersonate) {
      throw new HttpException(
        'Account cannot be deleted while impersonating',
        400
      );
    }

    // Cancel billing before scrubbing the account — once the account is
    // deleted there is no way to retry a failed cancellation
    const ownedOrgs = await this._userService.getOrgsToDeleteForAccount(
      user.id
    );

    for (const org of ownedOrgs) {
      try {
        await this._paymentService.cancelAllSubscriptions(org.id);
      } catch (err) {
        console.log(err);
        throw new HttpException(
          'Could not cancel your subscription, please try again or contact support',
          400
        );
      }
    }

    await this._userService.deleteAccount(user.id);

    return this.logout(response);
  }

  @Post('/logout')
  logout(@Res({ passthrough: true }) response: Response) {
    response.header('logout', 'true');
    response.cookie('auth', '', {
      domain: getCookieUrlFromDomain(process.env.FRONTEND_URL!),
      ...(!process.env.NOT_SECURED
        ? {
            secure: true,
            httpOnly: true,
            sameSite: 'none',
          }
        : {}),
      maxAge: -1,
      expires: new Date(0),
    });

    response.cookie('showorg', '', {
      domain: getCookieUrlFromDomain(process.env.FRONTEND_URL!),
      ...(!process.env.NOT_SECURED
        ? {
            secure: true,
            httpOnly: true,
            sameSite: 'none',
          }
        : {}),
      maxAge: -1,
      expires: new Date(0),
    });

    response.cookie('viewas', '', {
      domain: getCookieUrlFromDomain(process.env.FRONTEND_URL!),
      ...(!process.env.NOT_SECURED
        ? {
            secure: true,
            httpOnly: true,
            sameSite: 'none',
          }
        : {}),
      maxAge: -1,
      expires: new Date(0),
    });

    response.cookie('impersonate', '', {
      domain: getCookieUrlFromDomain(process.env.FRONTEND_URL!),
      ...(!process.env.NOT_SECURED
        ? {
            secure: true,
            httpOnly: true,
            sameSite: 'none',
          }
        : {}),
      maxAge: -1,
      expires: new Date(0),
    });

    response.status(200).send();
  }

  @Post('/t')
  async trackEvent(
    @Res({ passthrough: true }) res: Response,
    @Req() req: Request,
    @GetUserFromRequest() user: User,
    @RealIP() ip: string,
    @UserAgent() userAgent: string,
    @Body()
    body: { tt: TrackEnum; fbclid: string; additional: Record<string, any> }
  ) {
    const { uniqueId, fbc, fbp } = applyTrackCookies(req, res, body.fbclid);
    this._trackService
      .track(
        uniqueId,
        ip,
        userAgent,
        body.tt,
        body.additional,
        fbc,
        user,
        fbp
      )
      .catch((err) => {});

    res.status(200).json({
      track: uniqueId,
    });
  }
}
