import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import dayjs from 'dayjs';
import { capitalize } from 'lodash';
import {
  ActivityLogRepository,
  CreateActivityLog,
} from '@gitroom/nestjs-libraries/database/prisma/logs/activity.log.repository';
import { ActivityLogQueryDto } from '@gitroom/nestjs-libraries/dtos/logs/logs.dto';
import { DEFAULT_LOGS_RETENTION_DAYS } from '@gitroom/nestjs-libraries/database/prisma/organizations/organization.service';
import { AuthService } from '@gitroom/helpers/auth/auth.service';
import { readableActivity } from '@gitroom/nestjs-libraries/logs/activity.routes';
import { ioRedis } from '@gitroom/nestjs-libraries/redis/redis.service';
import {
  formatLogsExport,
  LogsExportField,
} from '@gitroom/nestjs-libraries/database/prisma/logs/logs.export';

export type ActivityCategory =
  | 'auth'
  | 'post'
  | 'channel'
  | 'team'
  | 'settings'
  | 'media'
  | 'billing'
  | 'api'
  | 'other';

export interface RecordActivityLog extends CreateActivityLog {
  // channels the action was about, their names take the place of {channel} in
  // the summary or are added to it
  integrationIds?: string[];
}

export interface ActivityLogViewer {
  orgId: string;
  isInstanceAdmin: boolean;
  scope?: 'org' | 'all';
}

const RETENTION_INTERVAL = 60 * 60 * 1000;
const MAX_EXPORT_ROWS = 10000;

// "instagram" => "Instagram", "linkedin-page" => "Linkedin page"
export const providerLabel = (identifier: string) =>
  capitalize(String(identifier || '').replace(/[-_]/g, ' '));

@Injectable()
export class ActivityLogService implements OnModuleInit, OnModuleDestroy {
  private _retentionTimer?: NodeJS.Timeout;

  constructor(private _activityLogRepository: ActivityLogRepository) {}

  onModuleInit() {
    this._retentionTimer = setInterval(() => {
      this.deleteExpiredActivities().catch(() => {});
    }, RETENTION_INTERVAL);
    this._retentionTimer.unref();
  }

  onModuleDestroy() {
    if (this._retentionTimer) {
      clearInterval(this._retentionTimer);
    }
  }

  // Fire and forget: never throws, never blocks the request
  async record(input: RecordActivityLog): Promise<void> {
    try {
      const { integrationIds, ...data } = input;
      let summary = data.summary;

      if (integrationIds?.length) {
        const integrations =
          await this._activityLogRepository.getIntegrationsNames(
            data.organizationId,
            integrationIds.slice(0, 20)
          );
        if (summary.includes('{channel}')) {
          const [channel] = integrations;
          summary = summary.replace('{channel}', () =>
            channel
              ? `${channel.name} (${providerLabel(channel.providerIdentifier)})`
              : 'a channel'
          );
        } else if (integrations.length) {
          summary +=
            ' for ' +
            integrations
              .map((p) => `${providerLabel(p.providerIdentifier)} (${p.name})`)
              .join(', ');
        }
      }

      const viewedBy = data.metadata?.viewedBy as { name: string } | undefined;
      if (viewedBy) {
        summary = `${summary.slice(
          0,
          800
        )} (by ${viewedBy.name}, viewing as this person)`;
      }

      await this._activityLogRepository.createActivity({
        ...data,
        summary: summary.slice(0, 1000),
        path: data.path?.slice(0, 500),
        userAgent: data.userAgent?.slice(0, 500),
      });
    } catch (err) {
      /** the activity log must never break the action **/
    }
  }

  // Signing in is not under an organization yet: write it to every
  // organization of the user, their admins all see who signed in
  async recordSignIn(
    jwt: string,
    details: {
      action: 'Signed in' | 'Signed up' | 'Joined by invitation';
      // only this one, their other organizations see a sign-in
      organizationId?: string;
      provider?: string;
      ip?: string;
      userAgent?: string;
    }
  ): Promise<void> {
    try {
      const payload = AuthService.verifyJWT(jwt) as any;
      if (!payload?.id || typeof payload.id !== 'string') {
        return;
      }

      const orgs = await this._activityLogRepository.getUserOrganizationsIds(
        payload.id
      );

      const provider = String(details.provider || '').toLowerCase();
      const via = !provider
        ? ''
        : provider === 'local'
        ? ' with email and password'
        : ` with ${providerLabel(provider)}`;

      const actionIn = (organizationId: string) =>
        details.organizationId && details.organizationId !== organizationId
          ? 'Signed in'
          : details.action;

      await Promise.all(
        orgs.slice(0, 50).map((org) =>
          this.record({
            organizationId: org.organizationId,
            userId: payload.id,
            category: 'auth',
            action: actionIn(org.organizationId),
            summary: `${actionIn(org.organizationId)}${via}`,
            ip: details.ip,
            userAgent: details.userAgent,
            ...(details.provider
              ? { metadata: { provider: details.provider } }
              : {}),
          })
        )
      );
    } catch (err) {
      /** the activity log must never break the sign in **/
    }
  }

  private where(
    viewer: ActivityLogViewer,
    query: ActivityLogQueryDto
  ): Prisma.ActivityLogWhereInput {
    const and: Prisma.ActivityLogWhereInput[] = [];

    if (!(viewer.isInstanceAdmin && viewer.scope === 'all')) {
      and.push({ organizationId: viewer.orgId });
    }
    if (query.userId) {
      and.push({ userId: query.userId });
    }
    if (query.category) {
      and.push({ category: query.category });
    }
    if (query.from && dayjs(query.from).isValid()) {
      and.push({ createdAt: { gte: dayjs(query.from).toDate() } });
    }
    if (query.to && dayjs(query.to).isValid()) {
      and.push({ createdAt: { lte: dayjs(query.to).toDate() } });
    }
    if (query.q) {
      and.push({
        OR: [
          { summary: { contains: query.q, mode: 'insensitive' } },
          { action: { contains: query.q, mode: 'insensitive' } },
          { path: { contains: query.q, mode: 'insensitive' } },
          { entityId: query.q },
        ],
      });
    }

    return { AND: and };
  }

  async getActivities(viewer: ActivityLogViewer, query: ActivityLogQueryDto) {
    const page = query.page || 1;
    const pageSize = query.pageSize || 50;
    const where = this.where(viewer, query);

    const [items, total, members] = await Promise.all([
      this._activityLogRepository.getActivities(
        where,
        (page - 1) * pageSize,
        pageSize
      ),
      this._activityLogRepository.countActivities(where),
      this._activityLogRepository.getMembers(viewer.orgId),
    ]);

    return {
      items: items.map(readableActivity).map((item) => ({
        id: item.id,
        createdAt: item.createdAt,
        user: item.user
          ? {
              id: item.user.id,
              name: item.user.name,
              email: item.user.email,
              picture: item.user.picture?.path ?? undefined,
            }
          : null,
        category: item.category,
        action: item.action,
        summary: item.summary,
        method: item.method ?? undefined,
        path: item.path ?? undefined,
        statusCode: item.statusCode ?? undefined,
        entityType: item.entityType ?? undefined,
        entityId: item.entityId ?? undefined,
        ip: item.ip ?? undefined,
        userAgent: item.userAgent ?? undefined,
      })),
      total,
      page,
      pageSize,
      users: members.map((member) => member.user),
    };
  }

  async exportActivities(
    viewer: ActivityLogViewer,
    query: ActivityLogQueryDto,
    orgName: string
  ) {
    const rows = await this._activityLogRepository.getActivities(
      this.where(viewer, query),
      0,
      MAX_EXPORT_ROWS
    );

    return formatLogsExport(
      'QueueUp activity log',
      orgName,
      {
        userId: query.userId,
        category: query.category,
        q: query.q,
        from: query.from,
        to: query.to,
        scope: viewer.scope,
      },
      rows.map(readableActivity).map(
        (row): LogsExportField[] => [
          ['Time', row.createdAt],
          [
            'User',
            row.user
              ? `${row.user.name || ''} <${row.user.email}>`.trim()
              : 'system / API',
          ],
          ['Category', row.category],
          ['Action', row.action],
          ['Summary', row.summary],
          ['Request', row.method ? `${row.method} ${row.path || ''}` : ''],
          ['Status code', row.statusCode],
          [
            'Entity',
            row.entityId
              ? `${row.entityType || 'item'} ${row.entityId}`
              : '',
          ],
          ['IP', row.ip],
          ['User agent', row.userAgent],
        ]
      )
    );
  }

  // Hourly, on one instance only (redis lock): drop the activities older than
  // the organization keeps them
  async deleteExpiredActivities() {
    const lock = await ioRedis.set(
      'logs:activity:retention',
      '1',
      'EX',
      RETENTION_INTERVAL / 1000 - 60,
      'NX'
    );
    if (lock !== 'OK') {
      return;
    }

    const custom =
      await this._activityLogRepository.getOrganizationsWithActivityRetention();
    for (const org of custom) {
      await this._activityLogRepository.deleteOrganizationActivitiesBefore(
        org.id,
        dayjs().subtract(org.activityRetentionDays!, 'day').toDate()
      );
    }

    await this._activityLogRepository.deleteActivitiesBefore(
      dayjs().subtract(DEFAULT_LOGS_RETENTION_DAYS, 'day').toDate(),
      custom.map((org) => org.id)
    );
  }
}
