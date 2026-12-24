import { Injectable } from '@nestjs/common';
import { Provider, User } from '@prisma/client';
import { CreateOrgUserDto } from '@gitroom/nestjs-libraries/dtos/auth/create.org.user.dto';
import { LoginUserDto } from '@gitroom/nestjs-libraries/dtos/auth/login.user.dto';
import { UsersService } from '@gitroom/nestjs-libraries/database/prisma/users/users.service';
import {
  InviteByToken,
  OrganizationService,
} from '@gitroom/nestjs-libraries/database/prisma/organizations/organization.service';
import { AuthService as AuthChecker } from '@gitroom/helpers/auth/auth.service';
import { AuthProviderManager } from '@gitroom/backend/services/auth/providers/providers.manager';
import dayjs from 'dayjs';
import { randomInt } from 'crypto';
import { ForgotReturnPasswordDto } from '@gitroom/nestjs-libraries/dtos/auth/forgot-return.password.dto';
import { EmailService } from '@gitroom/nestjs-libraries/services/email.service';
import { NewsletterService } from '@gitroom/nestjs-libraries/newsletter/newsletter.service';
import { AttributionService } from '@gitroom/nestjs-libraries/services/attribution/attribution.service';
import { ioRedis } from '@gitroom/nestjs-libraries/redis/redis.service';
import { makeSecureId } from '@gitroom/nestjs-libraries/services/make.secure.id';
import { ChangePasswordDto } from '@gitroom/nestjs-libraries/dtos/users/change.password.dto';
import { ChangeEmailDto } from '@gitroom/nestjs-libraries/dtos/users/change.email.dto';
import { AcceptInviteDto } from '@gitroom/nestjs-libraries/dtos/auth/accept.invite.dto';

@Injectable()
export class AuthService {
  constructor(
    private _userService: UsersService,
    private _organizationService: OrganizationService,
    private _emailService: EmailService,
    private _providerManager: AuthProviderManager,
    private _attributionService: AttributionService
  ) {}
  async canRegister(provider: string) {
    if (
      process.env.DISABLE_REGISTRATION !== 'true' ||
      provider === Provider.GENERIC
    ) {
      return true;
    }

    return (await this._organizationService.getCount()) === 0;
  }

  async routeAuth(
    provider: Provider,
    body: CreateOrgUserDto | LoginUserDto,
    ip: string,
    userAgent: string,
    invite?: InviteByToken
  ) {
    if (provider === Provider.LOCAL) {
      if (process.env.DISALLOW_PLUS && body.email.includes('+')) {
        throw new Error('Email with plus sign is not allowed');
      }
      if (body instanceof CreateOrgUserDto) {
        body.email = body.email.toLowerCase();
      }
      const user = await this._userService.getUserByEmail(body.email);
      if (body instanceof CreateOrgUserDto) {
        if (user) {
          throw new Error('Email already exists');
        }

        if (!(await this.canRegister(provider))) {
          throw new Error('Registration is disabled');
        }

        const create = await this._organizationService.createOrgAndUser(
          body,
          ip,
          userAgent
        );

        this._attributionService
          .lead(create.users[0].user, body.attribution)
          .catch((err) => {});

        const addedOrg = invite
          ? await this._organizationService.joinByInvite(create.users[0].user, invite)
          : false;

        const obj = { addedOrg, jwt: await this.jwt(create.users[0].user) };
        await this._emailService.sendEmailSync(
          body.email,
          'Activate your account',
          `Click <a href="${process.env.FRONTEND_URL}/auth/activate/${obj.jwt}">here</a> to activate your account`
        );
        return obj;
      }

      if (!user || !AuthChecker.comparePassword(body.password, user.password)) {
        throw new Error('Invalid user name or password');
      }

      // Existing user logging in with a valid team invite: join the inviting
      // org. Done BEFORE the activation gate on purpose, so a not-yet-activated
      // user still gets the membership recorded -- the same model as a brand-new
      // signup via invite, which is also added to the org while still
      // unactivated. Activation remains required to actually use it: the throw
      // below (and the auth middleware) keep an unactivated user out until they
      // verify their email.
      const addedOrg = invite
        ? await this._organizationService.joinByInvite(user, invite)
        : false;

      // the link of the email proves the address
      if (addedOrg && !user.activated && invite?.proven) {
        await this._userService.activateUser(user.id);
        user.activated = true;
      }

      if (!user.activated) {
        throw new Error('User is not activated');
      }

      await this.assertHasOrg(user.id);
      return { addedOrg, jwt: await this.jwt(user) };
    }

    const user = await this.loginOrRegisterProvider(
      provider,
      body as CreateOrgUserDto,
      ip,
      userAgent
    );

    const addedOrg = invite
      ? await this._organizationService.joinByInvite(user, invite)
      : false;
    return { addedOrg, jwt: await this.jwt(user) };
  }

  // the invitation of the link they opened, kept in a cookie until they join
  async getInviteFromCookie(cookie?: string) {
    return cookie
      ? (await this._organizationService.getInviteByToken(cookie)).invite
      : undefined;
  }

  // someone removed from their only team has nothing to sign in to
  private async assertHasOrg(userId: string) {
    const orgs = await this._organizationService.getOrgsByUserId(userId);
    if (!orgs.some((p) => !p.users[0].disabled)) {
      throw new Error(
        orgs.length
          ? 'Your access is paused, the plan of your team does not include more members. Ask your admin'
          : 'You are not in a team anymore. Ask your admin for a new invitation'
      );
    }
  }

  async getInvite(token: string, auth?: string) {
    const { invite, problem } =
      await this._organizationService.getInviteByToken(token);
    if (!invite) {
      return { valid: false, reason: problem };
    }

    const hasAccount =
      !!invite.email &&
      !!(await this._userService.getUserByEmail(invite.email));
    return {
      valid: true,
      organization: invite.organization,
      invitedBy: invite.invitedBy,
      email: invite.email,
      role: invite.role,
      teamRoles: invite.teamRoles,
      hasAccount,
      needsPassword:
        !!invite.email &&
        !hasAccount &&
        !!(await this._userService.getUserWithoutPassword(invite.email)),
      socialLogin:
        invite.email && !hasAccount
          ? await this._organizationService.getSocialLogin(invite.email)
          : null,
      signedInAs: await this.getSignedInEmail(auth),
    };
  }

  private async getSignedInEmail(auth?: string) {
    try {
      const { id } = AuthChecker.verifyJWT(auth!) as { id: string };
      const user = await this._userService.getUserById(id);
      if (!user?.activated) {
        return null;
      }
      await this.assertHasOrg(user.id);
      return user.email;
    } catch (err) {
      return null;
    }
  }

  // The page of the invitation: a new account in that team, without a company
  // of their own, or the password of the account they have.
  async acceptInvite(
    token: string,
    body: AcceptInviteDto,
    ip: string,
    userAgent: string
  ) {
    const { invite } = await this._organizationService.getInviteByToken(token);
    const failed =
      'This invitation does not work anymore. Ask for a new invitation';
    if (!invite) {
      throw new Error(failed);
    }
    const email = invite.email || body.email?.trim().toLowerCase();
    if (!email) {
      throw new Error('Enter your email');
    }

    let user: User | null = await this._userService.getUserByEmail(email);
    if (user) {
      if (!invite.email) {
        throw new Error(
          'This email has an account already. Sign in with it to join'
        );
      }
      if (!AuthChecker.comparePassword(body.password, user.password)) {
        throw new Error('Wrong password');
      }
      if (!(await this._organizationService.joinByInvite(user, invite))) {
        throw new Error(failed);
      }
      if (!user.activated && invite.proven) {
        await this._userService.activateUser(user.id);
        user.activated = true;
      }
    } else {
      const social = await this._organizationService.getSocialLogin(email);
      if (social) {
        throw new Error(
          (await this._userService.getUserWithoutPassword(email))
            ? 'This email has an account without a password. Set one with "Forgot password" on the sign-in page, then open this invitation again'
            : `This email has an account with ${social}. Continue with ${social} to join`
        );
      }
      if (!body.name?.trim()) {
        throw new Error('Enter your name');
      }
      if (body.password.length < 8) {
        throw new Error('Choose a password of at least 8 characters');
      }
      user =
        (await this._organizationService.createInvitedUser(
          invite,
          {
            email,
            name: body.name.trim(),
            password: body.password,
            provider: Provider.LOCAL,
          },
          ip,
          userAgent
        )) || null;
      if (!user) {
        throw new Error(failed);
      }
    }

    if (!user.activated) {
      await this.resendActivationEmail(user.email);
      return { activate: true as const };
    }
    return { jwt: await this.jwt(user), organizationId: invite.orgId };
  }

  private async loginOrRegisterProvider(
    provider: Provider,
    body: CreateOrgUserDto,
    ip: string,
    userAgent: string
  ) {
    const providerInstance = this._providerManager.getProvider(provider);
    const providerToken = await this.loadProviderToken(
      provider,
      body.providerToken
    );
    const providerUser = await providerInstance.getUser(providerToken);

    if (!providerUser) {
      throw new Error('Invalid provider token');
    }

    const user = await this._userService.getUserByProvider(
      providerUser.id,
      provider
    );
    if (user) {
      return user;
    }

    if (!(await this.canRegister(provider))) {
      throw new Error('Registration is disabled');
    }

    const create = await this._organizationService.createOrgAndUser(
      {
        company: body.company,
        email: providerUser.email,
        password: '',
        provider,
        providerId: providerUser.id,
        datafast_visitor_id: body.datafast_visitor_id,
      },
      ip,
      userAgent
    );

    this._track('register', providerUser.email, body.datafast_visitor_id).catch(
      (err) => {}
    );

    this._attributionService
      .lead(create.users[0].user, body.attribution)
      .catch((err) => {});

    await NewsletterService.register(providerUser.email);

    try {
      if (providerInstance?.postRegistration) {
        await providerInstance.postRegistration(providerToken, create.id);
      }
    } catch (err) {
      // Don't fail registration if postRegistration fails
    }

    return create.users[0].user;
  }

  private async storeProviderToken(provider: string, token: string) {
    const id = makeSecureId(64);
    await ioRedis.set(`providerToken:${provider}:${id}`, token, 'EX', 3600);
    return id;
  }

  private async loadProviderToken(provider: string, id: string) {
    const token = await ioRedis.get(`providerToken:${provider}:${id}`);
    if (!token) {
      throw new Error('Invalid provider token');
    }

    return token;
  }

  private async _track(
    name: string,
    email: string,
    datafast_visitor_id: string
  ) {
    if (email && datafast_visitor_id && process.env.DATAFAST_API_KEY) {
      try {
        await fetch('https://datafa.st/api/v1/goals', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.DATAFAST_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            datafast_visitor_id: datafast_visitor_id,
            name: name,
            metadata: {
              email,
            },
          }),
        });
      } catch (err) {}
    }
  }

  async forgot(email: string) {
    // nobody should wait for an email that can't be sent
    if (!this._emailService.hasProvider()) {
      throw new Error('Email is not set up');
    }

    const user =
      (await this._userService.getUserByEmail(email)) ||
      (await this._userService.getUserWithoutPassword(email));
    if (!user) {
      return false;
    }

    const resetValues = AuthChecker.signJWT({
      id: user.id,
      email: user.email,
      expires: dayjs().add(20, 'minutes').format('YYYY-MM-DD HH:mm:ss'),
    });

    await this._emailService.sendEmailSync(
      user.email,
      'Reset your password',
      `You have requested to reset your password. <br />Click <a href="${process.env.FRONTEND_URL}/auth/forgot/${resetValues}">here</a> to reset your password<br />The link will expire in 20 minutes`
    );
  }

  async forgotReturn(body: ForgotReturnPasswordDto) {
    let user: { id: string; email?: string; expires: string };
    try {
      user = AuthChecker.verifyJWT(body.token) as typeof user;
    } catch (err) {
      // a link that is not complete
      return false;
    }
    // only a link of forgot() has an expiry, a session is no reset link
    if (
      typeof user.id !== 'string' ||
      typeof user.expires !== 'string' ||
      dayjs(user.expires).isBefore(dayjs())
    ) {
      return false;
    }

    // a link in the mailbox of an address they no longer use
    const current = await this._userService.getUserById(user.id);
    if (!current || current.email !== user.email) {
      return false;
    }

    const reset = await this._userService.resetPassword(user.id, body.password);
    if (reset) {
      // whoever asked for it may be the reason for the new password
      await ioRedis.del(
        `change-email:${user.id}`,
        `password-tries:${user.id}`
      );
    }
    return reset;
  }

  // a signed-in browser alone is not enough to take over the account
  private async assertPassword(id: string, password: string) {
    const user = await this._userService.getUserById(id);
    if (!user || user.providerName !== Provider.LOCAL || !user.password) {
      throw new Error('You do not sign in with a password');
    }
    await this.assertTries(`password-tries:${id}`);
    if (!AuthChecker.comparePassword(password, user.password)) {
      throw new Error('Your current password is not right');
    }
    await ioRedis.del(`password-tries:${id}`);
    return user;
  }

  private async assertTries(key: string) {
    const tries = await ioRedis.incr(key);
    if (tries === 1) {
      await ioRedis.expire(key, 900);
    }
    if (tries > 5) {
      throw new Error('Too many tries. Wait 15 minutes and try again');
    }
  }

  async changePassword(id: string, body: ChangePasswordDto) {
    const user = await this.assertPassword(id, body.currentPassword);
    await this._userService.updatePassword(id, body.password);
    await ioRedis.del(`change-email:${id}`);
    this._emailService
      .sendEmailSync(
        user.email,
        'Your password was changed',
        `The password of your QueueUp account was changed. If this was not you, <a href="${process.env.FRONTEND_URL}/auth/forgot">set a new one</a> right away`
      )
      .catch(() => {});
  }

  // The new address gets a code first: with a typing mistake in it nobody
  // could sign in or reset the password anymore
  async changeEmail(id: string, body: ChangeEmailDto) {
    const email = body.email.toLowerCase();
    if (process.env.DISALLOW_PLUS && email.includes('+')) {
      throw new Error('Email with plus sign is not allowed');
    }
    const user = await this.assertPassword(id, body.currentPassword);
    if (user.email.toLowerCase() === email) {
      throw new Error('This is your email already');
    }
    if (await this._userService.getUserByEmail(email)) {
      throw new Error('This email has a QueueUp account already');
    }
    if (!this._emailService.hasProvider()) {
      await this.saveEmail(id, email);
      return { changed: true };
    }

    const code = String(randomInt(1000000)).padStart(6, '0');
    await ioRedis.set(
      `change-email:${id}`,
      JSON.stringify({ email, code }),
      'EX',
      1200
    );
    const sent = await this._emailService.sendEmailSync(
      email,
      'Confirm your new email',
      `Enter this code in QueueUp to use this address for your account: <strong>${code}</strong><br />The code works for 20 minutes. If you did not ask for it, you can ignore this email`
    );
    if (!sent) {
      throw new Error('Could not send the code. Please try again');
    }
    return { changed: false };
  }

  // the address can be taken between the check and here
  private async saveEmail(id: string, email: string) {
    try {
      await this._userService.updateEmail(id, email);
    } catch (err) {
      throw new Error('This email has a QueueUp account already');
    }
  }

  async confirmEmail(id: string, code: string) {
    const waiting = await ioRedis.get(`change-email:${id}`);
    if (!waiting) {
      throw new Error('This code does not work anymore. Ask for a new one');
    }
    await this.assertTries(`change-email-tries:${id}`);
    const change = JSON.parse(waiting) as { email: string; code: string };
    if (change.code !== code) {
      throw new Error('This code is not right');
    }
    // somebody can have taken it since
    if (await this._userService.getUserByEmail(change.email)) {
      throw new Error('This email has a QueueUp account already');
    }
    const user = await this._userService.getUserById(id);
    await this.saveEmail(id, change.email);
    await ioRedis.del(`change-email:${id}`, `change-email-tries:${id}`);
    this._emailService
      .sendEmailSync(
        user!.email,
        'Your email was changed',
        `Your QueueUp account uses ${change.email} from now on. If this was not you, tell the admin of your workspace right away`
      )
      .catch(() => {});
    return { changed: true };
  }

  async activate(code: string, tracking: string) {
    let user: { id: string; activated: boolean; email: string };
    try {
      user = AuthChecker.verifyJWT(code) as typeof user;
    } catch (err) {
      // a link that is not complete
      return false;
    }
    if (user.id && !user.activated) {
      const getUserAgain = await this._userService.getUserByEmail(user.email);
      if (getUserAgain.activated) {
        return false;
      }
      await this._userService.activateUser(user.id);
      user.activated = true;
      this._track('register', user.email, tracking).catch((err) => {});
      await NewsletterService.register(user.email);
      return this.jwt(user as any);
    }

    return false;
  }

  async resendActivationEmail(email: string) {
    const user = await this._userService.getUserByEmail(email);

    if (!user) {
      throw new Error('User not found');
    }

    if (user.activated) {
      throw new Error('Account is already activated');
    }

    const jwt = await this.jwt(user);

    await this._emailService.sendEmailSync(
      user.email,
      'Activate your account',
      `Click <a href="${process.env.FRONTEND_URL}/auth/activate/${jwt}">here</a> to activate your account`
    );

    return true;
  }

  oauthLink(provider: string, query?: any) {
    const providerInstance = this._providerManager.getProvider(provider);
    return providerInstance.generateLink(query);
  }

  async checkExists(
    provider: string,
    code: string,
    redirectUri?: string,
    state?: string,
    stateCookie?: string,
    invite?: InviteByToken,
    ip = '',
    userAgent = ''
  ) {
    // the mobile app passes redirect_uri and keeps no cookies, the web flow
    // never passes it, so the state nonce is only enforced for the web flow
    if (
      !process.env.NOT_SECURED &&
      !redirectUri &&
      (!state || state !== stateCookie)
    ) {
      throw new Error('Invalid state');
    }

    const providerInstance = this._providerManager.getProvider(provider);
    const token = await providerInstance.getToken(code, redirectUri);
    const user = await providerInstance.getUser(token);
    if (!user) {
      throw new Error('Invalid user');
    }
    const checkExists = await this._userService.getUserByProvider(
      user.id,
      provider as Provider
    );
    if (checkExists) {
      // Existing user signing in via OAuth while holding a valid team invite.
      // This path bypasses routeAuth, so join the inviting org here too (OAuth
      // accounts are always activated, so there is no activation gate to clear).
      const addedOrg = invite
        ? await this._organizationService.joinByInvite(checkExists, invite)
        : false;
      await this.assertHasOrg(checkExists.id);
      return { jwt: await this.jwt(checkExists), addedOrg };
    }

    // invited and new: no sign-up form that asks for a company
    if (invite) {
      if (!this._organizationService.isInviteFor(invite, user.email)) {
        throw new Error(
          `This invitation is for ${invite.email}, you signed in as ${user.email}`
        );
      }
      const created = await this._organizationService.createInvitedUser(
        invite,
        {
          email: user.email,
          provider: provider.toUpperCase() as Provider,
          providerId: user.id,
        },
        ip,
        userAgent
      );
      if (created) {
        return {
          jwt: await this.jwt(created),
          addedOrg: { organizationId: invite.orgId },
        };
      }
    }

    return { token: await this.storeProviderToken(provider, token) };
  }

  private async jwt(user: User) {
    if (user.password) {
      delete user.password;
    }
    return AuthChecker.signJWT(user);
  }
}
