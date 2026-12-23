import { PrismaRepository } from '@gitroom/nestjs-libraries/database/prisma/prisma.service';
import { Injectable } from '@nestjs/common';

@Injectable()
export class NotificationsRepository {
  constructor(
    private _notifications: PrismaRepository<'notifications'>,
    private _user: PrismaRepository<'user'>
  ) {}

  getLastReadNotification(userId: string) {
    return this._user.model.user.findFirst({
      where: {
        id: userId,
      },
      select: {
        lastReadNotifications: true,
      },
    });
  }

  // the ones for everyone in the organization and the person's own ones, a
  // designer or content creator only gets their own
  private visibleTo(userId: string, onlyOwn: boolean) {
    return onlyOwn ? { userId } : { OR: [{ userId: null }, { userId }] };
  }

  async getMainPageCount(
    organizationId: string,
    userId: string,
    onlyOwn = false
  ) {
    const { lastReadNotifications } = (await this.getLastReadNotification(
      userId
    ))!;

    return {
      total: await this._notifications.model.notifications.count({
        where: {
          organizationId,
          ...this.visibleTo(userId, onlyOwn),
          createdAt: {
            gt: lastReadNotifications!,
          },
        },
      }),
    };
  }

  async createNotification(organizationId: string, content: string) {
    await this._notifications.model.notifications.create({
      data: {
        organizationId,
        content,
      },
    });
  }

  async createUserNotifications(
    organizationId: string,
    userIds: string[],
    content: string,
    link?: string
  ) {
    await this._notifications.model.notifications.createMany({
      data: userIds.map((userId) => ({
        organizationId,
        userId,
        content,
        link,
      })),
    });
  }

  async getNotificationsSince(organizationId: string, since: string) {
    return this._notifications.model.notifications.findMany({
      where: {
        organizationId,
        userId: null,
        createdAt: {
          gte: new Date(since),
        },
      },
    });
  }

  async getNotificationsPaginated(organizationId: string, page: number) {
    const limit = 100;
    const skip = page * limit;

    const where = {
      organizationId,
      // the public API has no person, so never someone's own notifications
      userId: null as string | null,
      deletedAt: null as Date | null,
    };

    const [notifications, total] = await Promise.all([
      this._notifications.model.notifications.findMany({
        where,
        orderBy: {
          createdAt: 'desc',
        },
        skip,
        take: limit,
        select: {
          id: true,
          content: true,
          link: true,
          createdAt: true,
        },
      }),
      this._notifications.model.notifications.count({ where }),
    ]);

    return {
      notifications,
      total,
      page,
      limit,
      hasMore: skip + notifications.length < total,
    };
  }

  async getNotifications(
    organizationId: string,
    userId: string,
    onlyOwn = false,
    markRead = true
  ) {
    const { lastReadNotifications } = (await this.getLastReadNotification(
      userId
    ))!;

    if (markRead) {
      await this._user.model.user.update({
        where: {
          id: userId,
        },
        data: {
          lastReadNotifications: new Date(),
        },
      });
    }

    return {
      lastReadNotifications,
      notifications: await this._notifications.model.notifications.findMany({
        orderBy: {
          createdAt: 'desc',
        },
        take: 30,
        where: {
          organizationId,
          ...this.visibleTo(userId, onlyOwn),
        },
        select: {
          createdAt: true,
          content: true,
        },
      }),
    };
  }
}
