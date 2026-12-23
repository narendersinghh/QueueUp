import { Injectable } from '@nestjs/common';
import { NotificationsRepository } from '@gitroom/nestjs-libraries/database/prisma/notifications/notifications.repository';
import { EmailService } from '@gitroom/nestjs-libraries/services/email.service';
import { OrganizationRepository } from '@gitroom/nestjs-libraries/database/prisma/organizations/organization.repository';
import { isCreativeOnly } from '@gitroom/nestjs-libraries/user/creative.member';
import { escape } from 'lodash';
import { TemporalService } from 'nestjs-temporal-core';
import { TypedSearchAttributes } from '@temporalio/common';
import { organizationId } from '@gitroom/nestjs-libraries/temporal/temporal.search.attribute';

export type NotificationType = 'success' | 'fail' | 'info';

@Injectable()
export class NotificationService {
  constructor(
    private _notificationRepository: NotificationsRepository,
    private _emailService: EmailService,
    private _organizationRepository: OrganizationRepository,
    private _temporalService: TemporalService
  ) {}

  getMainPageCount(organizationId: string, userId: string, onlyOwn = false) {
    return this._notificationRepository.getMainPageCount(
      organizationId,
      userId,
      onlyOwn
    );
  }

  getNotificationsPaginated(organizationId: string, page: number) {
    return this._notificationRepository.getNotificationsPaginated(
      organizationId,
      page
    );
  }

  getNotifications(
    organizationId: string,
    userId: string,
    onlyOwn = false,
    markRead = true
  ) {
    return this._notificationRepository.getNotifications(
      organizationId,
      userId,
      onlyOwn,
      markRead
    );
  }

  async inAppNotification(
    orgId: string,
    subject: string,
    message: string,
    sendEmail = false,
    digest = false,
    type: NotificationType = 'success'
  ) {
    await this._notificationRepository.createNotification(orgId, message);
    if (!sendEmail) {
      return;
    }

    if (digest) {
      try {
        await this._temporalService.client
          .getRawClient()
          ?.workflow.signalWithStart('digestEmailWorkflow', {
            workflowId: 'digest_email_workflow_' + orgId,
            signal: 'email',
            signalArgs: [
              [
                {
                  title: subject,
                  message,
                  type,
                },
              ],
            ],
            taskQueue: 'main',
            workflowIdConflictPolicy: 'USE_EXISTING',
            args: [{ organizationId: orgId }],
            typedSearchAttributes: new TypedSearchAttributes([
              {
                key: organizationId,
                value: orgId,
              },
            ]),
          });
      } catch (err) {}

      return;
    }

    await this.sendEmailsToOrg(orgId, subject, message, type);
  }

  // Only these people see it, everyone else in the organization doesn't
  async notifyUsers(
    orgId: string,
    users: { id: string; email: string; sendSuccessEmails: boolean }[],
    subject: string,
    message: string,
    link: string
  ) {
    if (!users.length) {
      return;
    }

    await this._notificationRepository.createUserNotifications(
      orgId,
      users.map((user) => user.id),
      `${message} ${link}`,
      link
    );

    for (const user of users) {
      if (user.sendSuccessEmails) {
        await this.sendEmail(
          user.email,
          subject,
          `${escape(message)}<br /><a href="${link}">Open it in QueueUp</a>`
        );
      }
    }
  }

  async sendEmailsToOrg(
    orgId: string,
    subject: string,
    message: string,
    type?: NotificationType
  ) {
    const userOrg = await this._organizationRepository.getAllUsersOrgs(orgId);
    for (const user of userOrg?.users || []) {
      // designers and content creators only get what is addressed to them
      if (isCreativeOnly(user)) {
        continue;
      }
      // 'info' type is always sent regardless of preferences
      if (type !== 'info') {
        // Filter users based on their email preferences
        if (type === 'success' && !user.user.sendSuccessEmails) {
          continue;
        }
        if (type === 'fail' && !user.user.sendFailureEmails) {
          continue;
        }
      }
      await this.sendEmail(user.user.email, subject, message);
    }
  }

  // Like sendEmailsToOrg, only to the admins of the organization: for what an
  // admin has to act on (reconnecting a channel)
  async sendEmailsToOrgAdmins(
    orgId: string,
    subject: string,
    message: string,
    type?: NotificationType
  ) {
    const team = await this._organizationRepository.getTeam(orgId);
    for (const user of team?.users || []) {
      if (user.role !== 'ADMIN' && user.role !== 'SUPERADMIN') {
        continue;
      }
      if (type === 'success' && !user.user.sendSuccessEmails) {
        continue;
      }
      if (type === 'fail' && !user.user.sendFailureEmails) {
        continue;
      }
      await this.sendEmail(user.user.email, subject, message);
    }
  }

  async sendEmail(to: string, subject: string, html: string, replyTo?: string) {
    await this._emailService.sendEmail(to, subject, html, 'top', replyTo);
  }

  hasEmailProvider() {
    return this._emailService.hasProvider();
  }
}
