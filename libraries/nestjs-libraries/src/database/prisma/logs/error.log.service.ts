import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash } from 'crypto';
import dayjs from 'dayjs';
import {
  CreateErrorLog,
  ErrorLogRepository,
} from '@gitroom/nestjs-libraries/database/prisma/logs/error.log.repository';
import {
  ClientErrorDto,
  ErrorLogBulkDto,
  ErrorLogBulkFilterDto,
  ErrorLogFiltersDto,
  ErrorLogQueryDto,
} from '@gitroom/nestjs-libraries/dtos/logs/logs.dto';
import { DEFAULT_LOGS_RETENTION_DAYS } from '@gitroom/nestjs-libraries/database/prisma/organizations/organization.service';
import { AuthService } from '@gitroom/helpers/auth/auth.service';
import { ioRedis } from '@gitroom/nestjs-libraries/redis/redis.service';
import {
  formatLogsExport,
  LogsExportField,
} from '@gitroom/nestjs-libraries/database/prisma/logs/logs.export';

export type ErrorLogSource =
  | 'frontend'
  | 'backend'
  | 'worker'
  | 'integration'
  | 'database';

export interface RecordErrorLog {
  source: ErrorLogSource;
  level?: 'error' | 'warning';
  message: string;
  stack?: string;
  url?: string;
  method?: string;
  statusCode?: number;
  platform?: string;
  organizationId?: string | null;
  userId?: string | null;
  extra?: Record<string, unknown>;
}

// who is looking at the log: instance admins also see the errors without an
// organization, and every organization with scope "all"
export interface ErrorLogViewer {
  orgId: string;
  userId: string;
  isInstanceAdmin: boolean;
  scope?: 'org' | 'all';
}

const RETENTION_INTERVAL = 60 * 60 * 1000;
const MAX_EXTRA_LENGTH = 10000;
const MAX_EXPORT_ROWS = 5000;

// Strip what changes between two occurrences of the same error (ids, numbers,
// urls) so they get the same fingerprint
export const normaliseErrorMessage = (message: string) =>
  (message || '')
    .replace(/https?:\/\/[^\s'"<>)]+/gi, '<url>')
    .replace(
      /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi,
      '<uuid>'
    )
    .replace(/\b[0-9a-f]{16,}\b/gi, '<id>')
    .replace(/\d+(\.\d+)?/g, '<n>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 500);

// The first frame of a V8 ("at fn (file:1:2)") or Firefox / Safari
// ("fn@file:1:2") stack, without the origin and line numbers
export const topStackFrame = (stack?: string) => {
  const frame = (stack || '')
    .split('\n')
    .map((line) => line.trim())
    .find((line) => /^at\s/.test(line) || /^[^\s]*@\S+:\d+/.test(line));

  if (!frame) {
    return '';
  }

  return frame
    .replace(/https?:\/\/[^/\s)]+/gi, '')
    .replace(/\?[^\s:)]*/g, '')
    .replace(/:\d+(:\d+)?/g, '')
    .replace(/\b[0-9a-f]{8,}\b/gi, '<hash>');
};

export const errorFingerprint = (
  source: string,
  message: string,
  stack?: string
) =>
  createHash('sha1')
    .update(
      [source, normaliseErrorMessage(message), topStackFrame(stack)].join('|')
    )
    .digest('hex');

const limitExtra = (extra?: Record<string, unknown>) => {
  if (!extra || typeof extra !== 'object') {
    return undefined;
  }
  try {
    const text = JSON.stringify(extra);
    if (text.length <= MAX_EXTRA_LENGTH) {
      return JSON.parse(text) as Record<string, unknown>;
    }
    return { truncated: true, preview: text.slice(0, 2000) };
  } catch (err) {
    return undefined;
  }
};

// the Temporal worker interceptors are created outside of Nest's container,
// they reach the service through this holder
export const errorLogRecorder: { service?: ErrorLogService } = {};

@Injectable()
export class ErrorLogService implements OnModuleInit, OnModuleDestroy {
  private _retentionTimer?: NodeJS.Timeout;

  constructor(private _errorLogRepository: ErrorLogRepository) {
    errorLogRecorder.service = this;
  }

  onModuleInit() {
    this._retentionTimer = setInterval(() => {
      this.deleteExpiredErrors().catch(() => {});
    }, RETENTION_INTERVAL);
    this._retentionTimer.unref();
  }

  onModuleDestroy() {
    if (this._retentionTimer) {
      clearInterval(this._retentionTimer);
    }
  }

  // Never throws: recording an error must not break what failed
  async record(input: RecordErrorLog): Promise<void> {
    try {
      const data: CreateErrorLog = {
        organizationId: input.organizationId || null,
        userId: input.userId || null,
        source: input.source,
        level: input.level === 'warning' ? 'warning' : 'error',
        message: String(input.message || 'Unknown error').slice(0, 2000),
        stack: input.stack ? String(input.stack).slice(0, 20000) : undefined,
        url: input.url ? String(input.url).slice(0, 2000) : undefined,
        method: input.method,
        statusCode: input.statusCode,
        platform: input.platform,
        fingerprint: errorFingerprint(input.source, input.message, input.stack),
        extra: limitExtra(input.extra),
      };

      const existing = await this._errorLogRepository.getErrorByFingerprint(
        data.organizationId,
        data.fingerprint
      );

      if (existing) {
        await this._errorLogRepository.repeatError(existing.id, data);
        return;
      }

      await this._errorLogRepository.createError(data);
    } catch (err) {
      // the organization or user doesn't exist (anymore): keep it as a system error
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2003' &&
        (input.organizationId || input.userId)
      ) {
        return this.record({ ...input, organizationId: null, userId: null });
      }
    }
  }

  recordClientError(
    body: ClientErrorDto,
    identity: { organizationId?: string | null; userId?: string | null },
    userAgent?: string
  ) {
    return this.record({
      source: 'frontend',
      level: body.level === 'warning' ? 'warning' : 'error',
      message: body.message,
      stack: body.stack,
      url: body.url,
      organizationId: identity.organizationId,
      userId: identity.userId,
      extra: {
        ...(body.extra || {}),
        ...(body.componentStack ? { componentStack: body.componentStack } : {}),
        ...(userAgent ? { userAgent: String(userAgent).slice(0, 500) } : {}),
      },
    });
  }

  // No auth on the public endpoint: the user and organization are only taken
  // from a valid session cookie, never from what the client claims
  async recordPublicClientError(
    body: ClientErrorDto,
    auth?: string,
    showOrg?: string,
    userAgent?: string
  ) {
    let identity: { organizationId?: string; userId?: string } = {};
    try {
      const payload = auth ? (AuthService.verifyJWT(auth) as any) : null;
      if (payload?.id && typeof payload.id === 'string') {
        const orgs = await this._errorLogRepository.getUserOrganizationsIds(
          payload.id
        );
        const org =
          orgs.find((o) => o.organizationId === showOrg) || orgs[0];
        identity = {
          userId: payload.id,
          organizationId: org?.organizationId,
        };
      }
    } catch (err) {
      identity = {};
    }

    return this.recordClientError(body, identity, userAgent);
  }

  private scopeWhere(viewer: ErrorLogViewer): Prisma.ErrorLogWhereInput {
    if (viewer.isInstanceAdmin && viewer.scope === 'all') {
      return {};
    }

    if (viewer.isInstanceAdmin) {
      return {
        OR: [{ organizationId: viewer.orgId }, { organizationId: null }],
      };
    }

    return { organizationId: viewer.orgId };
  }

  private filtersWhere(
    viewer: ErrorLogViewer,
    filters: ErrorLogFiltersDto,
    ignore?: 'status' | 'source'
  ): Prisma.ErrorLogWhereInput {
    const and: Prisma.ErrorLogWhereInput[] = [this.scopeWhere(viewer)];

    if (ignore !== 'status' && filters.status === 'open') {
      and.push({ resolved: false });
    }
    if (ignore !== 'status' && filters.status === 'resolved') {
      and.push({ resolved: true });
    }
    if (ignore !== 'source' && filters.source) {
      and.push({ source: filters.source });
    }
    if (filters.level) {
      and.push({ level: filters.level });
    }
    if (filters.q) {
      and.push({
        OR: [
          { message: { contains: filters.q, mode: 'insensitive' } },
          { url: { contains: filters.q, mode: 'insensitive' } },
          { platform: { contains: filters.q, mode: 'insensitive' } },
          // the client and the channel of a failed post
          ...['clientName', 'channelName'].map((key) => ({
            extra: {
              path: [key],
              string_contains: filters.q,
              mode: 'insensitive' as const,
            },
          })),
          { fingerprint: filters.q },
        ],
      });
    }

    return { AND: and };
  }

  async getErrors(viewer: ErrorLogViewer, query: ErrorLogQueryDto) {
    const page = query.page || 1;
    const pageSize = query.pageSize || 50;
    const filters: ErrorLogFiltersDto = {
      status: query.status || 'open',
      ...this.cleanFilters(query),
    };
    const where = this.filtersWhere(viewer, filters);
    const withoutStatus = this.filtersWhere(viewer, filters, 'status');

    const [items, total, open, resolved, bySource] = await Promise.all([
      this._errorLogRepository.getErrors(where, (page - 1) * pageSize, pageSize),
      this._errorLogRepository.countErrors(where),
      this._errorLogRepository.countErrors({
        AND: [withoutStatus, { resolved: false }],
      }),
      this._errorLogRepository.countErrors({
        AND: [withoutStatus, { resolved: true }],
      }),
      this._errorLogRepository.countErrorsBySource(
        this.filtersWhere(viewer, filters, 'source')
      ),
    ]);

    return {
      items: items.map((item) => this.toErrorItem(item)),
      total,
      page,
      pageSize,
      counts: {
        open,
        resolved,
        bySource: bySource.reduce(
          (all, row) => ({ ...all, [row.source]: row._count._all }),
          {} as Record<string, number>
        ),
      },
    };
  }

  bulkErrors(viewer: ErrorLogViewer, body: ErrorLogBulkDto) {
    return this.applyBulk(viewer, body.action, {
      AND: [this.scopeWhere(viewer), { id: { in: body.ids } }],
    });
  }

  bulkErrorsByFilter(viewer: ErrorLogViewer, body: ErrorLogBulkFilterDto) {
    return this.applyBulk(
      viewer,
      body.action,
      this.filtersWhere(viewer, this.cleanFilters(body.filters))
    );
  }

  private async applyBulk(
    viewer: ErrorLogViewer,
    action: ErrorLogBulkDto['action'],
    where: Prisma.ErrorLogWhereInput
  ) {
    const result =
      action === 'resolve'
        ? await this._errorLogRepository.resolveErrors(where, viewer.userId)
        : action === 'reopen'
        ? await this._errorLogRepository.reopenErrors(where)
        : await this._errorLogRepository.deleteErrors(where);

    return { updated: result.count };
  }

  async exportErrors(
    viewer: ErrorLogViewer,
    query: ErrorLogQueryDto,
    orgName: string
  ) {
    const ids = (query.ids || '')
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean);

    const filters: ErrorLogFiltersDto = {
      status: query.status || 'open',
      ...this.cleanFilters(query),
    };

    const where: Prisma.ErrorLogWhereInput = ids.length
      ? { AND: [this.scopeWhere(viewer), { id: { in: ids } }] }
      : this.filtersWhere(viewer, filters);

    const rows = await this._errorLogRepository.getErrors(
      where,
      0,
      MAX_EXPORT_ROWS
    );

    return formatLogsExport(
      'QueueUp error log',
      orgName,
      ids.length
        ? { ids: ids.join(','), scope: viewer.scope }
        : { ...filters, scope: viewer.scope },
      rows.map(
        (row): LogsExportField[] => [
          ['ID', row.id],
          ['Source', row.source],
          ['Level', row.level],
          ['Status', row.resolved ? 'resolved' : 'open'],
          ['Message', row.message],
          ['Count', row.count],
          ['First seen', row.firstSeen],
          ['Last seen', row.lastSeen],
          ['URL', row.url],
          ['Method', row.method],
          ['Status code', row.statusCode],
          ['Platform', row.platform],
          [
            'Organization',
            row.organization
              ? `${row.organization.name} (${row.organization.id})`
              : 'system',
          ],
          [
            'User',
            row.user ? `${row.user.name || ''} <${row.user.email}>`.trim() : '',
          ],
          ['Resolved at', row.resolvedAt],
          ['Resolved by', row.resolvedBy?.name || row.resolvedBy?.id],
          ['Fingerprint', row.fingerprint],
          ['Stack', row.stack, { block: true }],
          ['Extra', row.extra, { block: true }],
        ]
      )
    );
  }

  private cleanFilters(filters: ErrorLogFiltersDto): ErrorLogFiltersDto {
    return {
      ...(filters?.status ? { status: filters.status } : {}),
      ...(filters?.source ? { source: filters.source } : {}),
      ...(filters?.level ? { level: filters.level } : {}),
      ...(filters?.q ? { q: filters.q } : {}),
    };
  }

  private toErrorItem(
    row: Awaited<ReturnType<ErrorLogRepository['getErrors']>>[number]
  ) {
    return {
      id: row.id,
      source: row.source,
      level: row.level,
      message: row.message,
      stack: row.stack ?? undefined,
      url: row.url ?? undefined,
      method: row.method ?? undefined,
      statusCode: row.statusCode ?? undefined,
      platform: row.platform ?? undefined,
      fingerprint: row.fingerprint,
      count: row.count,
      firstSeen: row.firstSeen,
      lastSeen: row.lastSeen,
      resolved: row.resolved,
      resolvedAt: row.resolvedAt ?? undefined,
      resolvedBy: row.resolvedBy || null,
      user: row.user || null,
      organization: row.organization || null,
      extra: (row.extra as Record<string, unknown>) ?? undefined,
    };
  }

  // Hourly, on one instance only (redis lock): drop the errors not seen for
  // longer than the organization keeps them
  async deleteExpiredErrors() {
    const lock = await ioRedis.set(
      'logs:errors:retention',
      '1',
      'EX',
      RETENTION_INTERVAL / 1000 - 60,
      'NX'
    );
    if (lock !== 'OK') {
      return;
    }

    const custom =
      await this._errorLogRepository.getOrganizationsWithErrorRetention();
    for (const org of custom) {
      await this._errorLogRepository.deleteOrganizationErrorsBefore(
        org.id,
        dayjs().subtract(org.errorRetentionDays!, 'day').toDate()
      );
    }

    await this._errorLogRepository.deleteErrorsBefore(
      dayjs().subtract(DEFAULT_LOGS_RETENTION_DAYS, 'day').toDate(),
      custom.map((org) => org.id)
    );
  }
}
