import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  HttpException,
  Injectable,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { CreativeEventType, CreativeStatus } from '@prisma/client';
import { randomBytes } from 'crypto';
import dayjs from 'dayjs';
import { difference, uniq } from 'lodash';
import { ioRedis } from '@gitroom/nestjs-libraries/redis/redis.service';
import { UploadFactory } from '@gitroom/nestjs-libraries/upload/upload.factory';
import {
  ChannelRow,
  CreativeMedia,
  CreativeRow,
  CreativesRepository,
} from '@gitroom/nestjs-libraries/database/prisma/creatives/creatives.repository';
import { OrganizationService } from '@gitroom/nestjs-libraries/database/prisma/organizations/organization.service';
import { NotificationService } from '@gitroom/nestjs-libraries/database/prisma/notifications/notification.service';
import { isWebPath } from '@gitroom/nestjs-libraries/database/prisma/review-links/review.links.service';
import { ActivityLogService } from '@gitroom/nestjs-libraries/database/prisma/logs/activity.log.service';
import {
  canAccessCustomer,
  CreativeViewer,
  isCreativeOnly,
} from '@gitroom/nestjs-libraries/user/creative.member';
import {
  ApproveCreativeDto,
  ClientApproveDto,
  ClientChangesDto,
  CreateCreativeDto,
  CreativeChangesDto,
  CreativeClientDto,
  CreativeCommentDto,
  CreativeMediaDto,
  CreativeSendDto,
  CreativesQueryDto,
  CreativeVersionDto,
  UpdateCreativeDto,
} from '@gitroom/nestjs-libraries/dtos/creatives/creatives.dto';

const PAGE_SIZE = 60;
const RETENTION_INTERVAL = 60 * 60 * 1000;
// days without a change until the files are deleted, when the organization
// didn't pick
const DEFAULT_RETENTION_DAYS = 90;
const NOT_APPROVED: CreativeStatus[] = [
  'REQUESTED',
  'IN_REVIEW',
  'CHANGES_REQUESTED',
];
const NEWER_VERSION =
  'This creative was changed in the meantime, look at the latest version first';
// on one version, so a leaked link can't flood the team
const MAX_CLIENT_NOTES = 30;

type CreativeMember = Awaited<
  ReturnType<OrganizationService['getMembers']>
>[number];

@Injectable()
export class CreativesService implements OnModuleInit, OnModuleDestroy {
  private storage = UploadFactory.createStorage();
  private _retentionTimer?: NodeJS.Timeout;

  constructor(
    private _creativesRepository: CreativesRepository,
    private _organizationService: OrganizationService,
    private _notificationService: NotificationService,
    private _activityLogService: ActivityLogService
  ) {}

  onModuleInit() {
    this._retentionTimer = setInterval(() => {
      this.deleteExpiredFiles().catch((err) => {
        console.error('Could not clean up the creative files:', err);
      });
      this.remindDue().catch((err) => {
        console.error('Could not remind of the due creatives:', err);
      });
    }, RETENTION_INTERVAL);
    this._retentionTimer.unref();
  }

  onModuleDestroy() {
    if (this._retentionTimer) {
      clearInterval(this._retentionTimer);
    }
  }

  private onlyManagers(viewer: CreativeViewer) {
    if (viewer.creativeOnly) {
      throw new ForbiddenException('Only a social media manager can do this');
    }
  }

  private async load(viewer: CreativeViewer, id: string) {
    const creative = await this._creativesRepository.getCreative(viewer, id);
    if (!creative) {
      throw new NotFoundException('Creative not found');
    }

    return creative;
  }

  private channel(channel: ChannelRow) {
    return {
      id: channel.id,
      name: channel.customName || channel.name,
      picture: channel.picture,
      identifier: channel.providerIdentifier,
      customerId: channel.customerId,
    };
  }

  // a designer or content creator never sees an email address
  private personName(
    viewer: CreativeViewer,
    user: { name: string | null; email: string }
  ) {
    return user.name || (viewer.creativeOnly ? 'Team member' : user.email);
  }

  private async people(viewer: CreativeViewer, ids: (string | null)[]) {
    const users = await this._creativesRepository.getPeople(
      viewer.orgId,
      uniq(ids.filter((id) => id))
    );
    const byId = new Map(users.map((user) => [user.id, user]));

    return (id: string) => {
      const user = byId.get(id);
      return {
        id,
        name:
          !user || user.deletedAt
            ? 'Deleted user'
            : this.personName(viewer, user),
        picture: user?.picture?.path || null,
        teamRoles: user?.organizations[0]?.teamRoles || [],
      };
    };
  }

  // the last answer of the client is a yes to the current version
  private clientSaidYes(creative: CreativeRow) {
    const [last] = creative.events;
    return (
      last?.type === 'CLIENT_APPROVED' &&
      last.clientId === creative.customerId &&
      last.version === creative.version
    );
  }

  private clientApproved(creative: CreativeRow) {
    return (
      ['APPROVED', 'SCHEDULED'].includes(creative.status) &&
      this.clientSaidYes(creative)
    );
  }

  // in review, and someone of the team sent this version to the client
  private sentToClient(creative: {
    status: CreativeStatus;
    version: number;
    clientVersion: number | null;
  }) {
    return (
      creative.status === 'IN_REVIEW' &&
      creative.clientVersion === creative.version
    );
  }

  // it is on the page of the client, without an answer
  private waitingForClient(creative: CreativeRow) {
    return (
      (creative.status === 'APPROVED' || this.sentToClient(creative)) &&
      !creative.filesRemovedAt &&
      !!creative.customer?._count.creativeLinks &&
      !this.clientSaidYes(creative)
    );
  }

  private summary(
    viewer: CreativeViewer,
    creative: CreativeRow,
    person: Awaited<ReturnType<CreativesService['people']>>
  ) {
    const [current] = creative.versions;
    return {
      id: creative.id,
      title: creative.title,
      brief: creative.brief,
      status: creative.status,
      dueDate: creative.dueDate,
      publishDate: creative.publishDate,
      filesRemovedAt: creative.filesRemovedAt,
      version: creative.version,
      createdAt: creative.createdAt,
      updatedAt: creative.updatedAt,
      postGroup: creative.postGroup,
      client: creative.customer && {
        id: creative.customer.id,
        name: creative.customer.name,
      },
      channels: creative.channels
        .map((p) => p.integration)
        // a channel can move to another client after the creative was made
        .filter((p) => canAccessCustomer(viewer, p.customerId))
        .map((p) => this.channel(p)),
      createdBy: person(creative.createdById),
      assignees: creative.assigneeIds.map(person),
      content: current?.content || '',
      media: (current?.media || []) as unknown as CreativeMedia[],
      openNotes: creative._count.events,
      clientApproved: this.clientApproved(creative),
      canSendToClient: !this.clientSaidYes(creative),
      waitingForClient: this.waitingForClient(creative),
    };
  }

  async getCreatives(viewer: CreativeViewer, query: CreativesQueryDto) {
    const page = query.page || 0;
    const { creatives, counts } = await this._creativesRepository.getCreatives(
      viewer,
      {
        status: query.status,
        customer: query.customer,
        mine: query.mine === '1' || query.mine === 'true',
        unassigned: query.unassigned === '1',
        search: query.search,
        overdue: query.overdue === '1',
        sort: query.sort,
      },
      page,
      PAGE_SIZE
    );
    const person = await this.people(
      viewer,
      creatives.flatMap((p) => [p.createdById, ...p.assigneeIds])
    );

    const allCounts = Object.values(CreativeStatus).reduce(
      (all, status) => ({
        ...all,
        [status]: counts.find((p) => p.status === status)?._count._all || 0,
      }),
      {} as Record<CreativeStatus, number>
    );
    const total = query.status
      ? allCounts[query.status]
      : Object.values(allCounts).reduce((all, count) => all + count, 0);

    return {
      creatives: creatives.map((p) => this.summary(viewer, p, person)),
      counts: allCounts,
      total,
      page,
      hasMore: page * PAGE_SIZE + creatives.length < total,
    };
  }

  async getCreative(viewer: CreativeViewer, id: string) {
    const creative = await this.load(viewer, id);
    const [versions, events, posts] = await Promise.all([
      this._creativesRepository.getVersions(id),
      this._creativesRepository.getEvents(id),
      creative.status === 'SCHEDULED' && (creative.postId || creative.postGroup)
        ? this._creativesRepository.getPosts(viewer.orgId, creative)
        : undefined,
    ]);
    const person = await this.people(viewer, [
      creative.createdById,
      ...creative.assigneeIds,
      ...versions.map((p) => p.createdById),
      ...events.flatMap((p) => p.createdById || []),
    ]);

    return {
      ...this.summary(viewer, creative, person),
      versions: versions.map(({ createdById, ...version }) => ({
        ...version,
        createdBy: person(createdById),
      })),
      events: events.map(({ createdById, clientName, ...event }) => ({
        ...event,
        createdBy: createdById
          ? person(createdById)
          : {
              id: 'client',
              name: clientName
                ? `${clientName}, client`
                : creative.customer?.name || 'Client',
              picture: null,
              teamRoles: [],
            },
      })),
      ...(posts
        ? {
            // unknown for the ones scheduled before the post was kept
            postDeleted: !!creative.postId && !posts.length,
            posts: posts
              .filter(
                (p) =>
                  p.integration &&
                  canAccessCustomer(viewer, p.integration.customerId)
              )
              .map(({ integration, ...post }) => ({
                ...post,
                channel: this.channel(integration!),
              })),
          }
        : {}),
    };
  }

  async getClients(viewer: CreativeViewer) {
    const { clients, unassigned, open } =
      await this._creativesRepository.getClients(viewer);

    return {
      clients: clients.map(({ integrations, ...client }) => ({
        ...client,
        channels: integrations.map((p) => this.channel(p)),
        open: open.find((p) => p.customerId === client.id)?._count._all || 0,
      })),
      unassigned: unassigned.map((p) => this.channel(p)),
    };
  }

  async updateClient(
    viewer: CreativeViewer,
    id: string,
    body: CreativeClientDto
  ) {
    this.onlyManagers(viewer);
    if (!(await this._creativesRepository.getClient(viewer.orgId, id))) {
      throw new NotFoundException('Client not found');
    }

    return this._creativesRepository.updateClient(viewer.orgId, id, {
      website: body.website,
      about: body.about,
      brandNotes: body.brandNotes,
    });
  }

  async getPeople(viewer: CreativeViewer) {
    const members = await this._organizationService.getMembers(viewer.orgId);
    return {
      people: members.map((member) => ({
        id: member.user.id,
        name: this.personName(viewer, member.user),
        picture: member.user.picture?.path || null,
        teamRoles: member.teamRoles,
        manager: !isCreativeOnly(member),
        // only managers choose who makes a creative
        customerIds: viewer.creativeOnly ? [] : member.customerIds,
      })),
    };
  }

  private async checkClient(viewer: CreativeViewer, customerId: string | null) {
    if (
      !canAccessCustomer(viewer, customerId) ||
      (customerId &&
        !(await this._creativesRepository.getClient(viewer.orgId, customerId)))
    ) {
      throw new BadRequestException('Client not found');
    }
  }

  // the channels of the client, or any channel when there is no client
  private async checkChannels(
    viewer: CreativeViewer,
    customerId: string | null,
    ids: string[]
  ) {
    const channelIds = uniq(ids);
    const channels = channelIds.length
      ? await this._creativesRepository.getChannels(viewer.orgId, channelIds)
      : [];
    if (
      channels.length !== channelIds.length ||
      (customerId && channels.some((p) => p.customerId !== customerId))
    ) {
      throw new BadRequestException('Channel not found for this client');
    }

    return channelIds;
  }

  private async checkAssignees(
    viewer: CreativeViewer,
    customerId: string | null,
    ids: string[]
  ) {
    if (!ids.length) {
      return;
    }

    const members = await this._organizationService.getMembers(viewer.orgId);
    for (const id of ids) {
      const member = members.find((p) => p.user.id === id);
      if (!member) {
        throw new BadRequestException('This person is not in your team');
      }

      if (
        !canAccessCustomer(
          {
            creativeOnly: isCreativeOnly(member),
            customerIds: member.customerIds,
          },
          customerId
        )
      ) {
        throw new BadRequestException(
          `${this.personName(
            viewer,
            member.user
          )} does not work for this client`
        );
      }
    }
  }

  // the path of a file is always the stored one, never what the browser sent
  private async checkMedia(viewer: CreativeViewer, media: CreativeMediaDto[]) {
    if (!media.length) {
      return [];
    }

    const files = await this._creativesRepository.getMedia(
      viewer.orgId,
      uniq(media.map((p) => p.id))
    );

    return media.map(({ id }): CreativeMedia => {
      const file = files.find((p) => p.id === id);
      if (!file) {
        throw new BadRequestException('Media not found');
      }
      // the path changes once a video is processed
      if (file.status !== 'ready') {
        throw new BadRequestException(
          file.status === 'processing'
            ? 'A video is still being processed, try again in a moment'
            : 'A video could not be processed, upload it again'
        );
      }

      return {
        id: file.id,
        path: file.path,
        ...(file.thumbnail ? { thumbnail: file.thumbnail } : {}),
        ...(file.alt ? { alt: file.alt } : {}),
      };
    });
  }

  async createCreative(viewer: CreativeViewer, body: CreateCreativeDto) {
    const assigneeIds = uniq(body.assigneeIds || []);
    if (assigneeIds.length) {
      this.onlyManagers(viewer);
    }

    const customerId = body.customerId || null;
    const hasVersion = !!body.content?.trim() || !!body.media?.length;
    if (!hasVersion && viewer.creativeOnly) {
      throw new BadRequestException(
        'Add a caption, an image, a video or a PDF'
      );
    }

    await this.checkClient(viewer, customerId);
    const channelIds = await this.checkChannels(
      viewer,
      customerId,
      body.channelIds
    );
    await this.checkAssignees(viewer, customerId, assigneeIds);

    const { id } = await this._creativesRepository.createCreative(
      viewer.orgId,
      viewer.userId,
      {
        title: body.title,
        brief: body.brief || null,
        customerId,
        dueDate: body.dueDate ? new Date(body.dueDate) : null,
        publishDate: body.publishDate ? new Date(body.publishDate) : null,
        assigneeIds,
      },
      channelIds,
      hasVersion
        ? {
            content: body.content || '',
            media: await this.checkMedia(viewer, body.media || []),
            note: body.note || null,
          }
        : undefined
    );

    const creative = await this.getCreative(viewer, id);
    if (hasVersion) {
      this.notifySubmitted(viewer, creative);
    }
    this.notifyAssigned(viewer, creative, assigneeIds);

    return creative;
  }

  // Many requests at once, from a content calendar or the assistant. One that
  // is not possible doesn't stop the others, the answers are in the same order.
  async createRequests(viewer: CreativeViewer, requests: CreateCreativeDto[]) {
    this.onlyManagers(viewer);
    const results: {
      id?: string;
      title: string;
      duplicate?: boolean;
      error?: string;
    }[] = [];
    const assigned: Record<string, string[]> = {};

    for (const request of requests) {
      const { title } = request;
      try {
        const customerId = request.customerId || null;
        const assigneeIds = uniq(request.assigneeIds || []);
        const publishDate = request.publishDate
          ? new Date(request.publishDate)
          : null;
        await this.checkClient(viewer, customerId);
        const channelIds = await this.checkChannels(
          viewer,
          customerId,
          request.channelIds
        );
        await this.checkAssignees(viewer, customerId, assigneeIds);

        const same =
          publishDate &&
          (await this._creativesRepository.getSameRequest(
            viewer.orgId,
            { title, customerId, publishDate },
            channelIds
          ));
        if (same) {
          results.push({ id: same.id, title, duplicate: true });
          continue;
        }

        const { id } = await this._creativesRepository.createCreative(
          viewer.orgId,
          viewer.userId,
          {
            title,
            brief: request.brief || null,
            customerId,
            dueDate: request.dueDate ? new Date(request.dueDate) : null,
            publishDate,
            assigneeIds,
          },
          channelIds,
          undefined,
          request.content?.trim() ? request.content : undefined
        );
        results.push({ id, title });
        for (const assigneeId of assigneeIds) {
          assigned[assigneeId] = [...(assigned[assigneeId] || []), title];
        }
      } catch (err) {
        if (!(err instanceof HttpException)) {
          console.error('Could not create the creative request:', err);
        }
        results.push({
          title,
          error:
            err instanceof HttpException
              ? err.message
              : 'Could not create this request',
        });
      }
    }

    this.sendAssigned(viewer, assigned).catch(() => {});
    return { results };
  }

  // one message per person, however many they got
  private async sendAssigned(
    viewer: CreativeViewer,
    assigned: Record<string, string[]>
  ) {
    const members = await this._organizationService.getMembers(viewer.orgId);
    const actor =
      members.find((p) => p.user.id === viewer.userId)?.user.name ||
      'A team member';

    for (const { user } of members) {
      const titles = assigned[user.id];
      if (!titles || user.id === viewer.userId) {
        continue;
      }

      const names = titles
        .slice(0, 3)
        .map((title) => `"${title}"`)
        .join(', ');
      await this._notificationService.notifyUsers(
        viewer.orgId,
        [user],
        titles.length === 1
          ? 'You have a new creative'
          : `You have ${titles.length} new creatives`,
        titles.length === 1
          ? `${actor} assigned you to ${names}`
          : `${actor} assigned you to ${titles.length} creatives: ${names}${
              titles.length > 3 ? ` and ${titles.length - 3} more` : ''
            }`,
        `${process.env.FRONTEND_URL}/creatives`
      );
    }
  }

  // The assistant and MCP clients act for the organization. Without a person
  // the requests are the owner's.
  async agentViewer(orgId: string, userId?: string): Promise<CreativeViewer> {
    const managers = (await this._organizationService.getMembers(orgId)).filter(
      (p) => !isCreativeOnly(p)
    );
    const member =
      managers.find((p) => p.user.id === userId) ||
      managers.find((p) => p.role === 'SUPERADMIN') ||
      managers[0];
    if (!member) {
      throw new ForbiddenException('Only a social media manager can do this');
    }

    return {
      orgId,
      userId: member.user.id,
      creativeOnly: false,
      customerIds: [],
    };
  }

  // names only, never an email address
  async getCreativeTeam(orgId: string) {
    return (await this._organizationService.getMembers(orgId))
      .filter((p) => isCreativeOnly(p))
      .map((p) => ({
        id: p.user.id,
        name: p.user.name || 'Team member',
        roles: p.teamRoles as string[],
        groups: p.customerIds,
      }));
  }

  async getSettings(viewer: CreativeViewer) {
    const row = await this._creativesRepository.getRetention(viewer.orgId);
    return {
      retentionDays: row?.creativeRetentionDays ?? DEFAULT_RETENTION_DAYS,
    };
  }

  async updateSettings(viewer: CreativeViewer, retentionDays: number) {
    this.onlyManagers(viewer);
    const row = await this._creativesRepository.updateRetention(
      viewer.orgId,
      retentionDays
    );
    return { retentionDays: row.creativeRetentionDays };
  }

  // The people who make it hear about it a day before, the managers once it is
  // late. Every due date is announced once, a new one starts over
  async remindDue() {
    const now = dayjs();
    let after: string | undefined;
    while (true) {
      const creatives = await this._creativesRepository.getDue(
        now.subtract(2, 'day').toDate(),
        now.add(1, 'day').toDate(),
        after,
        PAGE_SIZE
      );
      for (const creative of creatives) {
        const late = now.isAfter(creative.dueDate);
        if (!late && creative.status === 'IN_REVIEW') {
          continue;
        }
        const first = await ioRedis.set(
          `creatives:due:${creative.id}:${+creative.dueDate!}:${
            late ? 'late' : 'soon'
          }`,
          '1',
          'EX',
          7 * 24 * 60 * 60,
          'NX'
        );
        if (first !== 'OK') {
          continue;
        }
        const makers = creative.assigneeIds.length
          ? creative.assigneeIds
          : [creative.createdById];
        await this.notifyMembers(
          creative.organizationId,
          { id: creative.id, client: creative.customer },
          (p) => (late ? !isCreativeOnly(p) : makers.includes(p.user.id)),
          late ? 'A creative is late' : 'A creative is due soon',
          `"${creative.title}"${
            creative.customer ? ` (${creative.customer.name})` : ''
          } ${
            late
              ? 'is past its due date and not approved yet'
              : 'is due within a day'
          }`
        ).catch(() => {});
      }
      if (creatives.length < PAGE_SIZE) {
        return;
      }
      after = creatives[creatives.length - 1].id;
    }
  }

  // Hourly, on one instance only (redis lock): delete the images and videos of
  // the creatives nobody touched for as long as the organization keeps them
  async deleteExpiredFiles() {
    const lock = await ioRedis.set(
      'creatives:files:retention',
      '1',
      'EX',
      RETENTION_INTERVAL / 1000 - 60,
      'NX'
    );
    if (lock !== 'OK') {
      return;
    }

    for (const { creativeRetentionDays } of [
      ...(await this._creativesRepository.getRetentions()),
      { creativeRetentionDays: null },
    ]) {
      await this.deleteFilesOf(creativeRetentionDays);
    }
  }

  private async deleteFilesOf(retentionDays: number | null) {
    const before = dayjs()
      .subtract(retentionDays ?? DEFAULT_RETENTION_DAYS, 'day')
      .toDate();
    let after: string | undefined;
    while (true) {
      const creatives = await this._creativesRepository.getExpired(
        retentionDays,
        before,
        after,
        PAGE_SIZE
      );
      for (const creative of creatives) {
        try {
          for (const file of await this._creativesRepository.removeFiles(
            creative,
            retentionDays,
            before
          )) {
            await this.storage.removeFile(file.path).catch((err) => {
              console.error(
                `Could not delete the creative file ${file.id}:`,
                err
              );
            });
          }
        } catch (err) {
          // the others still go on
          console.error(
            `Could not clean up the files of the creative ${creative.id}:`,
            err
          );
        }
      }
      if (creatives.length < PAGE_SIZE) {
        return;
      }
      after = creatives[creatives.length - 1].id;
    }
  }

  async updateCreative(
    viewer: CreativeViewer,
    id: string,
    body: UpdateCreativeDto
  ) {
    const creative = await this.load(viewer, id);
    if (viewer.creativeOnly) {
      if (
        creative.createdById !== viewer.userId ||
        [
          body.brief,
          body.dueDate,
          body.publishDate,
          body.assigneeIds,
          body.customerId,
        ].some((p) => p !== undefined)
      ) {
        throw new ForbiddenException(
          'You can only change the title and the channels of your own creatives'
        );
      }
      if (!NOT_APPROVED.includes(creative.status)) {
        throw new BadRequestException('This creative is already approved');
      }
    }

    const customerId =
      body.customerId === undefined
        ? creative.customerId
        : body.customerId || null;
    const newClient = customerId !== creative.customerId;
    if (newClient) {
      await this.checkClient(viewer, customerId);
    }

    const channelIds = body.channelIds
      ? await this.checkChannels(viewer, customerId, body.channelIds)
      : newClient && customerId
      ? // the channels of the previous client don't come along
        creative.channels
          .map((p) => p.integration)
          .filter((p) => p.customerId === customerId)
          .map((p) => p.id)
      : undefined;

    const assigneeIds = body.assigneeIds
      ? uniq(body.assigneeIds)
      : creative.assigneeIds;
    const newAssignees = difference(assigneeIds, creative.assigneeIds);
    // someone who left the team can stay on it, unless the client changes
    await this.checkAssignees(
      viewer,
      customerId,
      newClient ? assigneeIds : newAssignees
    );

    const updated = await this._creativesRepository.updateCreative(
      viewer.orgId,
      id,
      viewer.creativeOnly ? NOT_APPROVED : undefined,
      {
        title: body.title,
        brief: body.brief === undefined ? undefined : body.brief || null,
        dueDate:
          body.dueDate === undefined
            ? undefined
            : body.dueDate
            ? new Date(body.dueDate)
            : null,
        publishDate:
          body.publishDate === undefined
            ? undefined
            : body.publishDate
            ? new Date(body.publishDate)
            : null,
        customerId,
        // the next client gets it once someone sends it to them
        ...(newClient ? { clientVersion: null } : {}),
        assigneeIds,
      },
      channelIds
    );
    if (!updated) {
      throw new ConflictException(NEWER_VERSION);
    }

    const after = await this.getCreative(viewer, id);
    this.notifyAssigned(viewer, after, newAssignees);

    return after;
  }

  async addVersion(
    viewer: CreativeViewer,
    id: string,
    body: CreativeVersionDto
  ) {
    const creative = await this.load(viewer, id);
    // null is the same as left out
    const content = body.content ?? undefined;
    const media = body.media
      ? await this.checkMedia(viewer, body.media)
      : undefined;
    if (content === undefined && !media) {
      throw new BadRequestException(
        'Add a caption, an image, a video or a PDF'
      );
    }

    return this.submit(viewer, creative, {
      content,
      media,
      note: body.note || null,
    });
  }

  async restoreVersion(viewer: CreativeViewer, id: string, number: number) {
    const creative = await this.load(viewer, id);
    if (number === creative.version) {
      throw new BadRequestException('This is already the current version');
    }

    const versions = await this._creativesRepository.getVersions(id);
    if (!versions.some((p) => p.number === number)) {
      throw new NotFoundException('Version not found');
    }

    return this.submit(viewer, creative, { note: null, restoredFrom: number });
  }

  private async submit(
    viewer: CreativeViewer,
    { id, status }: CreativeRow,
    data: Parameters<CreativesRepository['addVersion']>[3]
  ) {
    if (
      status === 'SCHEDULED' ||
      !(await this._creativesRepository.addVersion(
        viewer.orgId,
        id,
        viewer.userId,
        data
      ))
    ) {
      throw new BadRequestException(
        'This creative is already scheduled, a social media manager has to reopen it first'
      );
    }

    const creative = await this.getCreative(viewer, id);
    this.notifySubmitted(viewer, creative);
    return creative;
  }

  // a pin needs an image of the version and both coordinates
  private pin(
    creative: { versions: { media: unknown }[] },
    body: CreativeCommentDto
  ) {
    const mediaIndex = body.mediaIndex ?? null;
    const x = body.x ?? null;
    const y = body.y ?? null;
    const media = (creative.versions[0]?.media || []) as unknown[];
    if (
      (x === null) !== (y === null) ||
      (x !== null && mediaIndex === null) ||
      (mediaIndex !== null && mediaIndex >= media.length)
    ) {
      throw new BadRequestException('This place is not on an image');
    }

    return { mediaIndex, x, y };
  }

  async addComment(
    viewer: CreativeViewer,
    id: string,
    body: CreativeCommentDto
  ) {
    const creative = await this.load(viewer, id);
    await this._creativesRepository.createEvent({
      creativeId: id,
      version: creative.version,
      type: 'COMMENT',
      message: body.message,
      ...this.pin(creative, body),
      createdById: viewer.userId,
    });

    const after = await this.getCreative(viewer, id);
    this.notify(
      viewer,
      after,
      // a question of a designer is for the managers too
      viewer.creativeOnly ? 'everyone' : 'team',
      'New comment on a creative',
      'commented on',
      body.message
    );
    return after;
  }

  async resolveComment(viewer: CreativeViewer, id: string, eventId: string) {
    await this.load(viewer, id);
    const note = await this._creativesRepository.getNote(id, eventId);
    if (!note) {
      throw new NotFoundException('Note not found');
    }

    await this._creativesRepository.resolveNote(
      note.id,
      note.resolvedAt ? null : new Date()
    );
    return this.getCreative(viewer, id);
  }

  private async changeStatus(
    viewer: CreativeViewer,
    id: string,
    from: { version: number; statuses: CreativeStatus[] },
    status: CreativeStatus,
    event: {
      type: CreativeEventType;
      message?: string | null;
      mediaIndex?: number | null;
      x?: number | null;
      y?: number | null;
    },
    data: { postGroup?: string; postId?: string } = {}
  ) {
    const changed = await this._creativesRepository.changeStatus(
      viewer.orgId,
      id,
      from,
      {
        ...data,
        status,
        // scheduling keeps who approved it, everything else starts over
        ...(status === 'APPROVED'
          ? { approvedById: viewer.userId, approvedAt: new Date() }
          : status === 'SCHEDULED'
          ? {}
          : { approvedById: null, approvedAt: null }),
        // back with the team, until someone sends it again
        ...(status === 'IN_REVIEW' ? { clientVersion: null } : {}),
      },
      { ...event, createdById: viewer.userId }
    );
    if (!changed) {
      throw new ConflictException(NEWER_VERSION);
    }

    return this.getCreative(viewer, id);
  }

  // the version the manager looked at has to be the current one
  private async loadForReview(
    viewer: CreativeViewer,
    id: string,
    version: number,
    statuses: CreativeStatus[]
  ) {
    this.onlyManagers(viewer);
    const creative = await this.load(viewer, id);
    if (creative.version !== version) {
      throw new ConflictException(NEWER_VERSION);
    }

    this.checkStatus(creative, statuses);
    return creative;
  }

  private checkStatus(creative: CreativeRow, statuses: CreativeStatus[]) {
    if (!statuses.includes(creative.status)) {
      throw new BadRequestException(
        `This is not possible while the creative is ${creative.status
          .toLowerCase()
          .replace('_', ' ')}`
      );
    }
  }

  async requestChanges(
    viewer: CreativeViewer,
    id: string,
    body: CreativeChangesDto
  ) {
    const statuses: CreativeStatus[] = [
      'IN_REVIEW',
      'CHANGES_REQUESTED',
      'APPROVED',
    ];
    const creative = await this.loadForReview(
      viewer,
      id,
      body.version,
      statuses
    );
    const after = await this.changeStatus(
      viewer,
      id,
      { version: body.version, statuses },
      'CHANGES_REQUESTED',
      {
        type: 'CHANGES_REQUESTED',
        message: body.message,
        ...this.pin(creative, body),
      }
    );
    this.notify(
      viewer,
      after,
      'team',
      'Changes requested on a creative',
      'asked for changes on',
      body.message
    );
    return after;
  }

  async approve(viewer: CreativeViewer, id: string, body: ApproveCreativeDto) {
    const statuses: CreativeStatus[] = ['IN_REVIEW', 'CHANGES_REQUESTED'];
    await this.loadForReview(viewer, id, body.version, statuses);
    const after = await this.changeStatus(
      viewer,
      id,
      { version: body.version, statuses },
      'APPROVED',
      { type: 'APPROVED', message: body.message || null }
    );
    this.notify(
      viewer,
      after,
      'team',
      'A creative was approved',
      'approved',
      body.message
    );
    return after;
  }

  async scheduled(viewer: CreativeViewer, id: string, postId: string) {
    this.onlyManagers(viewer);
    const { version, ...creative } = await this.load(viewer, id);
    this.checkStatus({ version, ...creative }, ['APPROVED']);
    // the group is made when the post is saved, so it's looked up here
    const post = await this._creativesRepository.getPost(viewer.orgId, postId);
    if (!post) {
      throw new BadRequestException('Post not found');
    }

    return this.changeStatus(
      viewer,
      id,
      { version, statuses: ['APPROVED'] },
      'SCHEDULED',
      { type: 'SCHEDULED' },
      { postGroup: post.group, postId }
    );
  }

  async reopen(viewer: CreativeViewer, id: string) {
    this.onlyManagers(viewer);
    const statuses: CreativeStatus[] = [
      'CHANGES_REQUESTED',
      'APPROVED',
      'SCHEDULED',
    ];
    const creative = await this.load(viewer, id);
    this.checkStatus(creative, statuses);
    return this.changeStatus(
      viewer,
      id,
      { version: creative.version, statuses },
      'IN_REVIEW',
      { type: 'REOPENED' }
    );
  }

  async deleteCreative(viewer: CreativeViewer, id: string) {
    const creative = await this.load(viewer, id);
    if (
      viewer.creativeOnly &&
      (creative.createdById !== viewer.userId ||
        !NOT_APPROVED.includes(creative.status))
    ) {
      throw new ForbiddenException(
        'You can only delete your own creatives until they are approved'
      );
    }

    return {
      success: await this._creativesRepository.updateCreative(
        viewer.orgId,
        id,
        viewer.creativeOnly ? NOT_APPROVED : undefined,
        { deletedAt: new Date() }
      ),
    };
  }

  // Puts the current version on the page of the client, everyone who works on
  // the creative can. Only managers get the link to that page: whoever has it
  // can answer for the client
  async sendToClient(
    viewer: CreativeViewer,
    id: string,
    body: CreativeSendDto
  ) {
    const statuses: CreativeStatus[] = ['IN_REVIEW', 'APPROVED'];
    const creative = await this.load(viewer, id);
    const { customerId, version } = creative;
    if (version !== body.version) {
      throw new ConflictException(NEWER_VERSION);
    }
    this.checkStatus(creative, statuses);
    if (!customerId) {
      throw new BadRequestException('Choose the client of this creative first');
    }
    await this.checkClient(viewer, customerId);
    const [current] = creative.versions;
    if (
      creative.filesRemovedAt ||
      (!current?.content?.trim() &&
        !((current?.media || []) as unknown[]).length)
    ) {
      throw new BadRequestException(
        'Add a caption, an image, a video or a PDF'
      );
    }
    if (this.clientSaidYes(creative)) {
      throw new BadRequestException('The client approved this version already');
    }

    const link = await this._creativesRepository.getClientLink(
      viewer.orgId,
      customerId
    );
    if (
      !link &&
      viewer.creativeOnly &&
      (await this._creativesRepository.hadClientLink(viewer.orgId, customerId))
    ) {
      throw new BadRequestException(
        'The page of this client is turned off. A social media manager can create a new link'
      );
    }
    const { token } = link || (await this.newClientLink(viewer, customerId));
    const answer = { token: viewer.creativeOnly ? null : token };
    // only asks for the link again
    if (link && creative.clientVersion === version) {
      return answer;
    }

    const sent = await this._creativesRepository.changeStatus(
      viewer.orgId,
      id,
      { version, statuses, where: { customerId } },
      { clientVersion: version },
      { type: 'SENT_TO_CLIENT', createdById: viewer.userId }
    );
    if (!sent) {
      throw new ConflictException(NEWER_VERSION);
    }

    this.notify(
      viewer,
      await this.getCreative(viewer, id),
      'managers',
      'A creative was sent to the client',
      'asked the client to approve'
    );
    return answer;
  }

  private newClientLink(viewer: CreativeViewer, customerId: string) {
    return this._creativesRepository.createClientLink(
      viewer.orgId,
      customerId,
      viewer.userId,
      randomBytes(24).toString('base64url')
    );
  }

  private async checkClientLink(viewer: CreativeViewer, customerId: string) {
    this.onlyManagers(viewer);
    if (
      !(await this._creativesRepository.getClient(viewer.orgId, customerId))
    ) {
      throw new NotFoundException('Client not found');
    }
  }

  async getClientLink(viewer: CreativeViewer, customerId: string) {
    await this.checkClientLink(viewer, customerId);
    const link = await this._creativesRepository.getClientLink(
      viewer.orgId,
      customerId
    );
    return { token: link?.token || null };
  }

  async createClientLink(viewer: CreativeViewer, customerId: string) {
    const link = await this.getClientLink(viewer, customerId);
    return link.token ? link : this.newClientLink(viewer, customerId);
  }

  async revokeClientLink(viewer: CreativeViewer, customerId: string) {
    await this.checkClientLink(viewer, customerId);
    await this._creativesRepository.revokeClientLink(viewer.orgId, customerId);
    return { token: null as string | null };
  }

  private async loadClientLink(token: string) {
    const link = await this._creativesRepository.getClientLinkByToken(token);
    if (!link) {
      throw new NotFoundException('Link not found');
    }
    return { link, active: !link.revokedAt && !link.customer.deletedAt };
  }

  // A creative as its client sees it: the version that waits for an answer, or
  // the one that was answered, never one the team still works on
  private clientView(
    creative: Awaited<
      ReturnType<CreativesRepository['getClientCreatives']>
    >[number]
  ) {
    const last = creative.events[creative.events.length - 1];
    const approved =
      last?.type === 'CLIENT_APPROVED' && last.version === creative.version;
    const scheduled = creative.status === 'SCHEDULED';
    const open = creative.status === 'APPROVED' || this.sentToClient(creative);
    const waiting = open && !approved;
    const number = waiting || scheduled ? creative.version : last?.version;
    const version = creative.versions.find((p) => p.number === number);
    if (!version) {
      return undefined;
    }

    const changes = last?.type === 'CHANGES_REQUESTED';
    return {
      id: creative.id,
      title: creative.title,
      version: version.number,
      status: waiting
        ? 'waiting'
        : scheduled && !approved
        ? // a manager didn't wait for the client
          'scheduled'
        : changes
        ? 'changes'
        : 'approved',
      scheduled,
      // more than one note can be left, until the team sends a new version
      canAsk:
        creative.version === version.number &&
        (open || (changes && creative.status === 'CHANGES_REQUESTED')),
      publishDate: creative.publishDate,
      answeredAt: waiting ? null : last.createdAt,
      content: version.content,
      media: ((version.media || []) as unknown as CreativeMedia[])
        .filter((p) => isWebPath(p.path))
        .map(({ path, thumbnail, alt }) => ({
          id: path,
          path,
          thumbnail: isWebPath(thumbnail) ? thumbnail : undefined,
          alt,
        })),
      channels: creative.channels.map(({ integration }) => ({
        name: integration.customName || integration.name,
        picture: integration.picture,
        identifier: integration.providerIdentifier,
      })),
      notes: creative.events.filter(
        (p) => p.version === version.number && p.type === 'CHANGES_REQUESTED'
      ),
      // what the client asked for on the version before this one. The events are
      // only the answers of this client, never a note of the team
      previousNotes:
        waiting && changes && last.version < version.number
          ? creative.events
              .filter(
                (p) =>
                  p.version === last.version && p.type === 'CHANGES_REQUESTED'
              )
              .map(({ id, message }) => ({ id, message }))
          : [],
    };
  }

  // The page a client opens without an account
  async getClientPage(token: string) {
    const { link, active } = await this.loadClientLink(token);
    // a link that is off only says who to ask for a new one
    if (!active) {
      return {
        active,
        organizationName: link.organization.name,
        organizationLogo: link.organization.logo?.path || null,
        clientName: null as string | null,
        creatives: [] as NonNullable<
          ReturnType<CreativesService['clientView']>
        >[],
      };
    }

    const creatives = await this._creativesRepository.getClientCreatives(
      link.organizationId,
      link.customerId
    );
    return {
      active,
      organizationName: link.organization.name,
      organizationLogo: link.organization.logo?.path || null,
      clientName: link.customer.name,
      creatives: creatives
        .map((p) => this.clientView(p))
        .filter((p): p is NonNullable<typeof p> => !!p),
    };
  }

  async clientApprove(
    token: string,
    id: string,
    body: ClientApproveDto,
    ip?: string
  ) {
    return this.clientAnswer(token, id, body, ip);
  }

  async clientRequestChanges(
    token: string,
    id: string,
    body: ClientChangesDto,
    ip?: string
  ) {
    return this.clientAnswer(token, id, body, ip, body);
  }

  private async clientAnswer(
    token: string,
    id: string,
    { version, name }: ClientApproveDto,
    ip?: string,
    changes?: ClientChangesDto
  ) {
    const { link, active } = await this.loadClientLink(token);
    if (!active) {
      throw new GoneException('This link was turned off');
    }

    const load = async () =>
      (
        await this._creativesRepository.getClientCreatives(
          link.organizationId,
          link.customerId,
          id
        )
      )[0];
    const creative = await load();
    const view = creative && this.clientView(creative);
    if (!view) {
      throw new NotFoundException('Creative not found');
    }
    if (
      view.version !== version ||
      !(changes ? view.canAsk : view.status === 'waiting')
    ) {
      throw new ConflictException(
        'This creative was changed in the meantime, look at it again'
      );
    }
    if (changes && view.notes.length >= MAX_CLIENT_NOTES) {
      throw new BadRequestException(
        'There are many notes already, wait for the new version'
      );
    }

    const open: CreativeStatus[] = ['APPROVED', 'IN_REVIEW'];
    const changed = await this._creativesRepository.changeStatus(
      link.organizationId,
      id,
      {
        version,
        statuses: changes ? [...open, 'CHANGES_REQUESTED'] : open,
        // it can go to another client, or back to the team, meanwhile
        where: {
          customerId: link.customerId,
          OR: [{ status: { not: 'IN_REVIEW' } }, { clientVersion: version }],
        },
      },
      changes
        ? {
            status: 'CHANGES_REQUESTED',
            approvedById: null,
            approvedAt: null,
          }
        : // the word of the client is enough, no manager has to approve it
          { status: 'APPROVED' },
      {
        type: changes ? 'CHANGES_REQUESTED' : 'CLIENT_APPROVED',
        clientId: link.customerId,
        clientName: name || null,
        ...(changes
          ? {
              message: changes.message,
              ...this.pin({ versions: [{ media: view.media }] }, changes),
            }
          : {}),
      }
    );
    if (!changed) {
      throw new ConflictException(
        'This creative was changed in the meantime, look at it again'
      );
    }

    const what = `${name || 'The client'} ${
      changes ? 'asked for changes on' : 'approved'
    } "${creative.title}" (${link.customer.name})${
      changes ? `: ${changes.message}` : ''
    }`;
    const makers = [
      creative.createdById,
      ...creative.assigneeIds,
      ...creative.versions.map((p) => p.createdById),
    ];
    this.notifyMembers(
      link.organizationId,
      { id, client: { id: link.customerId } },
      (p) => !isCreativeOnly(p) || makers.includes(p.user.id),
      changes
        ? 'A client asked for changes on a creative'
        : 'A client approved a creative',
      what
    ).catch(() => {});
    this._activityLogService
      .record({
        organizationId: link.organizationId,
        category: 'post',
        action: changes
          ? 'Client requested creative changes'
          : 'Client approved creative',
        summary: what,
        entityType: 'creative',
        entityId: id,
        ip,
        metadata: { clientLinkId: link.id },
      })
      .catch(() => {});

    return this.clientView(await load());
  }

  private notifyAssigned(
    viewer: CreativeViewer,
    creative: Awaited<ReturnType<CreativesService['getCreative']>>,
    ids: string[]
  ) {
    if (ids.length) {
      this.notify(
        viewer,
        creative,
        ids,
        'You have a new creative',
        'assigned you to'
      );
    }
  }

  private notifySubmitted(
    viewer: CreativeViewer,
    creative: Awaited<ReturnType<CreativesService['getCreative']>>
  ) {
    this.notify(
      viewer,
      creative,
      'managers',
      'A creative is waiting for your review',
      `submitted version ${creative.version} of`
    );
  }

  // Never awaited and never throws: the change is saved, whether people hear
  // about it or not
  private notify(
    viewer: CreativeViewer,
    creative: Awaited<ReturnType<CreativesService['getCreative']>>,
    to: 'managers' | 'team' | 'everyone' | string[],
    subject: string,
    action: string,
    message?: string
  ) {
    this.sendNotification(viewer, creative, to, subject, action, message).catch(
      () => {}
    );
  }

  private async sendNotification(
    viewer: CreativeViewer,
    creative: Awaited<ReturnType<CreativesService['getCreative']>>,
    to: 'managers' | 'team' | 'everyone' | string[],
    subject: string,
    action: string,
    message?: string
  ) {
    const members = await this._organizationService.getMembers(viewer.orgId);
    const actor =
      members.find((p) => p.user.id === viewer.userId)?.user.name ||
      'A team member';
    const team = [
      creative.createdBy.id,
      ...creative.assignees.map((p) => p.id),
      // someone who took a request that was open to everyone
      ...creative.versions.map((p) => p.createdBy.id),
    ];

    await this.notifyMembers(
      viewer.orgId,
      creative,
      (p) =>
        p.user.id !== viewer.userId &&
        (Array.isArray(to)
          ? to.includes(p.user.id)
          : (to !== 'team' && !isCreativeOnly(p)) ||
            (to !== 'managers' && team.includes(p.user.id))),
      subject,
      `${actor} ${action} "${creative.title}"${
        creative.client ? ` (${creative.client.name})` : ''
      }${message ? `: ${message}` : ''}`,
      members
    );
  }

  private async notifyMembers(
    orgId: string,
    creative: { id: string; client: { id: string } | null },
    to: (member: CreativeMember) => boolean,
    subject: string,
    message: string,
    members?: CreativeMember[]
  ) {
    await this._notificationService.notifyUsers(
      orgId,
      (members || (await this._organizationService.getMembers(orgId)))
        .filter(to)
        // someone who no longer works for the client doesn't hear about it
        .filter((p) =>
          canAccessCustomer(
            { creativeOnly: isCreativeOnly(p), customerIds: p.customerIds },
            creative.client?.id || null
          )
        )
        .map((p) => p.user),
      subject,
      message,
      `${process.env.FRONTEND_URL}/creatives?creative=${creative.id}`
    );
  }
}
