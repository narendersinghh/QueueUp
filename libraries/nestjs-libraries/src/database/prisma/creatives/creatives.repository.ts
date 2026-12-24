import {
  PrismaRepository,
  PrismaTransaction,
} from '@gitroom/nestjs-libraries/database/prisma/prisma.service';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreativeEventType, CreativeStatus, Prisma } from '@prisma/client';
import { CreativeViewer } from '@gitroom/nestjs-libraries/user/creative.member';

// the versions before the current one that can be restored
export const PREVIOUS_VERSIONS = 5;

export interface CreativeMedia {
  id: string;
  path: string;
  thumbnail?: string;
  alt?: string;
}

const channelSelect = {
  id: true,
  name: true,
  customName: true,
  picture: true,
  providerIdentifier: true,
  customerId: true,
};

const creativeSelect = {
  id: true,
  title: true,
  brief: true,
  status: true,
  dueDate: true,
  publishDate: true,
  filesRemovedAt: true,
  version: true,
  clientVersion: true,
  createdAt: true,
  updatedAt: true,
  postGroup: true,
  postId: true,
  customerId: true,
  createdById: true,
  assigneeIds: true,
  customer: {
    select: {
      id: true,
      name: true,
      // is there a page where the client can approve
      _count: {
        select: {
          creativeLinks: {
            where: {
              revokedAt: null as Date | null,
            },
          },
        },
      },
    },
  },
  channels: {
    where: {
      integration: {
        deletedAt: null as Date | null,
      },
    },
    select: {
      integration: {
        select: channelSelect,
      },
    },
  },
  // the current version is always the last one
  versions: {
    orderBy: {
      number: 'desc' as const,
    },
    take: 1,
    select: {
      content: true,
      media: true,
    },
  },
  // the last answer of the client
  events: {
    where: {
      clientId: { not: null as string | null },
    },
    orderBy: {
      createdAt: 'desc' as const,
    },
    take: 1,
    select: {
      clientId: true,
      type: true,
      version: true,
    },
  },
  _count: {
    select: {
      events: {
        where: {
          type: CreativeEventType.CHANGES_REQUESTED,
          resolvedAt: null as Date | null,
        },
      },
    },
  },
};

const clientSelect = {
  id: true,
  name: true,
  website: true,
  about: true,
  brandNotes: true,
};

export type CreativeRow = Prisma.CreativeGetPayload<{
  select: typeof creativeSelect;
}>;

export type ChannelRow = Prisma.IntegrationGetPayload<{
  select: typeof channelSelect;
}>;

@Injectable()
export class CreativesRepository {
  constructor(
    private _creative: PrismaRepository<'creative'>,
    private _creativeVersion: PrismaRepository<'creativeVersion'>,
    private _creativeEvent: PrismaRepository<'creativeEvent'>,
    private _creativeClientLink: PrismaRepository<'creativeClientLink'>,
    private _customer: PrismaRepository<'customer'>,
    private _integration: PrismaRepository<'integration'>,
    private _media: PrismaRepository<'media'>,
    private _organization: PrismaRepository<'organization'>,
    private _post: PrismaRepository<'post'>,
    private _user: PrismaRepository<'user'>,
    private _transaction: PrismaTransaction
  ) {}

  // the clients a designer or content creator works for
  private clientIds(viewer: CreativeViewer) {
    return viewer.creativeOnly && viewer.customerIds.length
      ? { in: viewer.customerIds }
      : undefined;
  }

  private scopeWhere(viewer: CreativeViewer): Prisma.CreativeWhereInput {
    return {
      organizationId: viewer.orgId,
      deletedAt: null,
      customerId: this.clientIds(viewer),
    };
  }

  async getCreatives(
    viewer: CreativeViewer,
    filters: {
      status?: CreativeStatus;
      customer?: string;
      mine?: boolean;
      unassigned?: boolean;
      search?: string;
      overdue?: boolean;
      sort?: 'dueDate' | 'publishDate';
    },
    page: number,
    limit: number
  ) {
    const where: Prisma.CreativeWhereInput = {
      AND: [
        this.scopeWhere(viewer),
        ...(filters.customer ? [{ customerId: filters.customer }] : []),
        ...(filters.mine
          ? [
              {
                OR: [
                  { createdById: viewer.userId },
                  { assigneeIds: { has: viewer.userId } },
                  ...(filters.unassigned
                    ? [
                        {
                          status: 'REQUESTED' as CreativeStatus,
                          assigneeIds: { isEmpty: true },
                        },
                        // taking one doesn't assign it
                        { versions: { some: { createdById: viewer.userId } } },
                      ]
                    : []),
                ],
              },
            ]
          : []),
        ...(filters.overdue
          ? [
              {
                dueDate: { lt: new Date() },
                status: {
                  notIn: ['APPROVED', 'SCHEDULED'] as CreativeStatus[],
                },
              },
            ]
          : []),
        ...(filters.search
          ? [
              {
                OR: [
                  ...['title' as const, 'brief' as const].map((field) => ({
                    [field]: {
                      contains: filters.search,
                      mode: 'insensitive' as const,
                    },
                  })),
                  {
                    customer: {
                      name: {
                        contains: filters.search,
                        mode: 'insensitive' as const,
                      },
                    },
                  },
                ],
              },
            ]
          : []),
      ],
    };

    const [creatives, counts] = await Promise.all([
      this._creative.model.creative.findMany({
        where: {
          ...where,
          ...(filters.status ? { status: filters.status } : {}),
        },
        orderBy: [
          ...(filters.sort
            ? [
                {
                  [filters.sort]: {
                    sort: 'asc' as const,
                    nulls: 'last' as const,
                  },
                },
              ]
            : []),
          { updatedAt: 'desc' as const },
          { id: 'asc' as const },
        ],
        skip: page * limit,
        take: limit,
        select: creativeSelect,
      }),
      this._creative.model.creative.groupBy({
        by: ['status'],
        where,
        _count: {
          _all: true,
        },
      }),
    ]);

    return { creatives, counts };
  }

  getCreative(viewer: CreativeViewer, id: string) {
    return this._creative.model.creative.findFirst({
      where: {
        ...this.scopeWhere(viewer),
        id,
      },
      select: creativeSelect,
    });
  }

  getVersions(creativeId: string) {
    return this._creativeVersion.model.creativeVersion.findMany({
      where: {
        creativeId,
        number: {
          gt: 0,
        },
      },
      orderBy: {
        number: 'desc',
      },
      select: {
        number: true,
        content: true,
        media: true,
        note: true,
        restoredFrom: true,
        createdById: true,
        createdAt: true,
      },
    });
  }

  getEvents(creativeId: string) {
    return this._creativeEvent.model.creativeEvent.findMany({
      where: {
        creativeId,
      },
      orderBy: {
        createdAt: 'asc',
      },
      select: {
        id: true,
        version: true,
        type: true,
        message: true,
        mediaIndex: true,
        x: true,
        y: true,
        createdById: true,
        clientName: true,
        createdAt: true,
        resolvedAt: true,
      },
    });
  }

  // people who left the organization or deleted their account included
  getPeople(orgId: string, ids: string[]) {
    return this._user.model.user.findMany({
      where: {
        id: {
          in: ids,
        },
      },
      select: {
        id: true,
        name: true,
        email: true,
        deletedAt: true,
        picture: {
          select: {
            path: true,
          },
        },
        organizations: {
          where: {
            organizationId: orgId,
          },
          select: {
            teamRoles: true,
          },
        },
      },
    });
  }

  async getClients(viewer: CreativeViewer) {
    const channels = {
      where: {
        organizationId: viewer.orgId,
        deletedAt: null as Date | null,
        inBetweenSteps: false,
      },
      orderBy: {
        name: 'asc' as const,
      },
      select: channelSelect,
    };

    const [clients, unassigned, open] = await Promise.all([
      this._customer.model.customer.findMany({
        where: {
          orgId: viewer.orgId,
          deletedAt: null,
          id: this.clientIds(viewer),
        },
        orderBy: {
          name: 'asc',
        },
        select: {
          ...clientSelect,
          integrations: channels,
        },
      }),
      this.clientIds(viewer)
        ? Promise.resolve([] as ChannelRow[])
        : this._integration.model.integration.findMany({
            ...channels,
            where: {
              ...channels.where,
              // the channels of a deleted client are not under any client
              OR: [
                { customerId: null },
                { customer: { deletedAt: { not: null } } },
              ],
            },
          }),
      this._creative.model.creative.groupBy({
        by: ['customerId'],
        where: {
          ...this.scopeWhere(viewer),
          status: {
            in: ['REQUESTED', 'IN_REVIEW', 'CHANGES_REQUESTED'],
          },
        },
        _count: {
          _all: true,
        },
      }),
    ]);

    return { clients, unassigned, open };
  }

  getClient(orgId: string, id: string) {
    return this._customer.model.customer.findFirst({
      where: {
        id,
        orgId,
        deletedAt: null,
      },
      select: {
        id: true,
      },
    });
  }

  updateClient(
    orgId: string,
    id: string,
    data: { website?: string; about?: string; brandNotes?: string }
  ) {
    return this._customer.model.customer.update({
      where: {
        id,
        orgId,
      },
      data,
      select: clientSelect,
    });
  }

  getClientLink(orgId: string, customerId: string) {
    return this._creativeClientLink.model.creativeClientLink.findFirst({
      where: {
        organizationId: orgId,
        customerId,
        revokedAt: null,
      },
      orderBy: {
        createdAt: 'asc',
      },
      select: {
        token: true,
      },
    });
  }

  // also when it was turned off
  hadClientLink(orgId: string, customerId: string) {
    return this._creativeClientLink.model.creativeClientLink.count({
      where: {
        organizationId: orgId,
        customerId,
      },
    });
  }

  createClientLink(
    orgId: string,
    customerId: string,
    userId: string,
    token: string
  ) {
    return this._creativeClientLink.model.creativeClientLink.create({
      data: {
        organizationId: orgId,
        customerId,
        createdById: userId,
        token,
      },
      select: {
        token: true,
      },
    });
  }

  revokeClientLink(orgId: string, customerId: string) {
    return this._creativeClientLink.model.creativeClientLink.updateMany({
      where: {
        organizationId: orgId,
        customerId,
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });
  }

  getClientLinkByToken(token: string) {
    return this._creativeClientLink.model.creativeClientLink.findUnique({
      where: {
        token,
        organization: { deletedAt: null },
      },
      select: {
        id: true,
        organizationId: true,
        customerId: true,
        revokedAt: true,
        organization: {
          select: {
            name: true,
            logo: {
              select: {
                path: true,
              },
            },
          },
        },
        customer: {
          select: {
            name: true,
            deletedAt: true,
          },
        },
      },
    });
  }

  // what a client can see: approved by a manager, sent to the client, or
  // answered by the client
  async getClientCreatives(orgId: string, customerId: string, id?: string) {
    const ready: Prisma.CreativeWhereInput[] = [
      { status: 'APPROVED' },
      // only set while the current version is with the client
      { status: 'IN_REVIEW', clientVersion: { not: null } },
    ];
    const [waiting, answered] = await Promise.all([
      this.findClientCreatives(orgId, customerId, { id, OR: ready }),
      this.findClientCreatives(
        orgId,
        customerId,
        {
          id,
          NOT: ready,
          events: { some: { clientId: customerId } },
        },
        // the history is cut off, what waits for an answer never is
        50
      ),
    ]);
    return [...waiting, ...answered];
  }

  private findClientCreatives(
    orgId: string,
    customerId: string,
    where: Prisma.CreativeWhereInput,
    take?: number
  ) {
    return this._creative.model.creative.findMany({
      where: {
        ...where,
        organizationId: orgId,
        customerId,
        deletedAt: null,
        filesRemovedAt: null,
      },
      orderBy: {
        updatedAt: 'desc',
      },
      take,
      select: {
        id: true,
        title: true,
        status: true,
        version: true,
        clientVersion: true,
        publishDate: true,
        createdById: true,
        assigneeIds: true,
        channels: {
          where: {
            integration: {
              deletedAt: null,
              customerId,
            },
          },
          select: {
            integration: {
              select: channelSelect,
            },
          },
        },
        versions: {
          select: {
            number: true,
            content: true,
            media: true,
            createdById: true,
          },
        },
        events: {
          // not the answers of another client it was made for before
          where: {
            clientId: customerId,
          },
          orderBy: {
            createdAt: 'asc',
          },
          select: {
            id: true,
            type: true,
            version: true,
            message: true,
            mediaIndex: true,
            x: true,
            y: true,
            createdAt: true,
          },
        },
      },
    });
  }

  getChannels(orgId: string, ids: string[]) {
    return this._integration.model.integration.findMany({
      where: {
        id: {
          in: ids,
        },
        organizationId: orgId,
        deletedAt: null,
        inBetweenSteps: false,
      },
      select: {
        id: true,
        customerId: true,
      },
    });
  }

  getMedia(orgId: string, ids: string[]) {
    return this._media.model.media.findMany({
      where: {
        id: {
          in: ids,
        },
        organizationId: orgId,
        deletedAt: null,
      },
      select: {
        id: true,
        path: true,
        thumbnail: true,
        alt: true,
        status: true,
      },
    });
  }

  getPost(orgId: string, id: string) {
    return this._post.model.post.findFirst({
      where: {
        id,
        organizationId: orgId,
        deletedAt: null,
      },
      select: {
        group: true,
      },
    });
  }

  // What happened to the post of a creative, one row for each channel. The
  // posts of several channels share a batch
  async getPosts(
    orgId: string,
    { postId, postGroup }: { postId: string | null; postGroup: string | null }
  ) {
    const post =
      postId &&
      (await this._post.model.post.findFirst({
        where: {
          id: postId,
          organizationId: orgId,
        },
        select: {
          batchId: true,
        },
      }));

    return this._post.model.post.findMany({
      where: {
        organizationId: orgId,
        parentPostId: null,
        deletedAt: null,
        ...(post && post.batchId
          ? { batchId: post.batchId }
          : postId
          ? { id: postId }
          : { group: postGroup! }),
      },
      select: {
        id: true,
        state: true,
        publishDate: true,
        releaseURL: true,
        integration: {
          select: channelSelect,
        },
      },
      orderBy: {
        createdAt: 'asc',
      },
    });
  }

  // still to be made or approved and due in this period
  getDue(from: Date, to: Date, after: string | undefined, take: number) {
    return this._creative.model.creative.findMany({
      where: {
        deletedAt: null,
        organization: { deletedAt: null },
        status: { in: ['REQUESTED', 'IN_REVIEW', 'CHANGES_REQUESTED'] },
        dueDate: { gte: from, lte: to },
        ...(after ? { id: { gt: after } } : {}),
      },
      orderBy: {
        id: 'asc',
      },
      take,
      select: {
        ...creativeSelect,
        organizationId: true,
      },
    });
  }

  // the same row of a content calendar that is uploaded twice
  getSameRequest(
    orgId: string,
    data: { title: string; customerId: string | null; publishDate: Date },
    channelIds: string[]
  ) {
    return this._creative.model.creative.findFirst({
      where: {
        ...data,
        organizationId: orgId,
        deletedAt: null,
        // a calendar can have a row for every channel of the same post
        AND: channelIds.map((integrationId) => ({
          channels: {
            some: {
              integrationId,
            },
          },
        })),
      },
      select: {
        id: true,
      },
    });
  }

  createCreative(
    orgId: string,
    userId: string,
    data: {
      title: string;
      brief: string | null;
      customerId: string | null;
      dueDate: Date | null;
      publishDate: Date | null;
      assigneeIds: string[];
    },
    channelIds: string[],
    version?: { content: string; media: CreativeMedia[]; note: string | null },
    caption?: string
  ) {
    return this._creative.model.creative.create({
      data: {
        ...data,
        organizationId: orgId,
        createdById: userId,
        channels: {
          create: channelIds.map((integrationId) => ({ integrationId })),
        },
        ...(version
          ? {
              status: 'IN_REVIEW',
              version: 1,
              mediaIds: version.media.map((p) => p.id),
              versions: {
                create: {
                  number: 1,
                  content: version.content,
                  media: version.media as unknown as Prisma.InputJsonValue,
                  note: version.note,
                  createdById: userId,
                },
              },
              events: {
                create: {
                  version: 1,
                  type: 'SUBMITTED',
                  message: version.note,
                  createdById: userId,
                },
              },
            }
          : {
              status: 'REQUESTED',
              ...(caption
                ? {
                    versions: {
                      create: {
                        number: 0,
                        content: caption,
                        media: [],
                        createdById: userId,
                      },
                    },
                  }
                : {}),
            }),
      },
      select: {
        id: true,
      },
    });
  }

  // false when it is not in one of these statuses anymore
  updateCreative(
    orgId: string,
    id: string,
    statuses: CreativeStatus[] | undefined,
    data: Prisma.CreativeUncheckedUpdateManyInput,
    channelIds?: string[]
  ) {
    return this._transaction.model.$transaction(async (tx) => {
      const { count } = await tx.creative.updateMany({
        where: {
          id,
          organizationId: orgId,
          deletedAt: null,
          ...(statuses ? { status: { in: statuses } } : {}),
        },
        data: {
          ...data,
          updatedAt: new Date(),
        },
      });

      if (count && channelIds) {
        await tx.creativeChannel.deleteMany({
          where: {
            creativeId: id,
          },
        });
        await tx.creativeChannel.createMany({
          data: channelIds.map((integrationId) => ({
            creativeId: id,
            integrationId,
          })),
        });
      }

      return !!count;
    });
  }

  // The update takes the row first: a second submission waits for it and gets
  // the next number. False when the creative is scheduled or gone.
  addVersion(
    orgId: string,
    id: string,
    userId: string,
    data: {
      content?: string;
      media?: CreativeMedia[];
      note: string | null;
      restoredFrom?: number;
    }
  ) {
    return this._transaction.model.$transaction(async (tx) => {
      const { count } = await tx.creative.updateMany({
        where: {
          id,
          organizationId: orgId,
          deletedAt: null,
          status: {
            not: 'SCHEDULED',
          },
        },
        data: {
          version: {
            increment: 1,
          },
          status: 'IN_REVIEW',
          clientVersion: null,
          approvedById: null,
          approvedAt: null,
          filesRemovedAt: null,
          ...(data.media?.length
            ? { mediaIds: { push: data.media.map((p) => p.id) } }
            : {}),
        },
      });
      if (!count) {
        return false;
      }

      const { version: number } = await tx.creative.findUniqueOrThrow({
        where: {
          id,
        },
        select: {
          version: true,
        },
      });

      // what is left out stays as it was in the current version
      const source = await tx.creativeVersion.findUnique({
        where: {
          creativeId_number: {
            creativeId: id,
            number: data.restoredFrom ?? number - 1,
          },
        },
        select: {
          content: true,
          media: true,
        },
      });
      if (data.restoredFrom !== undefined && !source) {
        throw new NotFoundException('Version not found');
      }

      const content = data.content ?? source?.content ?? '';
      const media = (data.media ??
        source?.media ??
        []) as unknown as CreativeMedia[];
      if (!content.trim() && !media.length) {
        throw new BadRequestException(
          'Add a caption, an image, a video or a PDF'
        );
      }

      await tx.creativeVersion.create({
        data: {
          creativeId: id,
          number,
          content,
          media: media as unknown as Prisma.InputJsonValue,
          note: data.note,
          restoredFrom: data.restoredFrom,
          createdById: userId,
        },
        select: {
          id: true,
        },
      });

      await tx.creativeEvent.create({
        data: {
          creativeId: id,
          version: number,
          type: data.restoredFrom === undefined ? 'SUBMITTED' : 'RESTORED',
          message: data.note,
          createdById: userId,
        },
        select: {
          id: true,
        },
      });

      await tx.creativeVersion.deleteMany({
        where: {
          creativeId: id,
          number: {
            lt: number - PREVIOUS_VERSIONS,
          },
        },
      });

      return true;
    });
  }

  // Changes the status of the version that was looked at, false when there is
  // a newer one or the status changed in the meantime
  changeStatus(
    orgId: string,
    id: string,
    from: {
      version: number;
      statuses: CreativeStatus[];
      where?: Prisma.CreativeWhereInput;
    },
    data: Prisma.CreativeUncheckedUpdateManyInput,
    event: Omit<
      Prisma.CreativeEventUncheckedCreateInput,
      'creativeId' | 'version'
    >
  ) {
    return this._transaction.model.$transaction(async (tx) => {
      const { count } = await tx.creative.updateMany({
        where: {
          ...from.where,
          id,
          organizationId: orgId,
          deletedAt: null,
          version: from.version,
          status: {
            in: from.statuses,
          },
        },
        data,
      });
      if (!count) {
        return false;
      }

      // two people of the client at once: the second waited for the row
      if (event.type === 'CLIENT_APPROVED') {
        const last = await tx.creativeEvent.findFirst({
          where: {
            creativeId: id,
            version: from.version,
            clientId: event.clientId,
          },
          orderBy: {
            createdAt: 'desc',
          },
          select: {
            type: true,
          },
        });
        if (last?.type === event.type) {
          return false;
        }
      }

      await tx.creativeEvent.create({
        data: {
          ...event,
          creativeId: id,
          version: from.version,
        },
        select: {
          id: true,
        },
      });

      return true;
    });
  }

  createEvent(data: Prisma.CreativeEventUncheckedCreateInput) {
    return this._creativeEvent.model.creativeEvent.create({
      data,
      select: {
        id: true,
      },
    });
  }

  // only the notes can be resolved, not the history
  getNote(creativeId: string, id: string) {
    return this._creativeEvent.model.creativeEvent.findFirst({
      where: {
        id,
        creativeId,
        type: {
          in: ['COMMENT', 'CHANGES_REQUESTED'],
        },
      },
      select: {
        id: true,
        resolvedAt: true,
      },
    });
  }

  resolveNote(id: string, resolvedAt: Date | null) {
    return this._creativeEvent.model.creativeEvent.update({
      where: {
        id,
      },
      data: {
        resolvedAt,
      },
      select: {
        id: true,
      },
    });
  }

  getRetention(orgId: string) {
    return this._organization.model.organization.findUnique({
      where: {
        id: orgId,
      },
      select: {
        creativeRetentionDays: true,
      },
    });
  }

  updateRetention(orgId: string, creativeRetentionDays: number) {
    return this._organization.model.organization.update({
      where: {
        id: orgId,
      },
      data: {
        creativeRetentionDays,
      },
      select: {
        creativeRetentionDays: true,
      },
    });
  }

  // the periods organizations picked, 0 = never is not one of them
  getRetentions() {
    return this._organization.model.organization.findMany({
      where: {
        creativeRetentionDays: {
          gt: 0,
        },
      },
      distinct: ['creativeRetentionDays'],
      select: {
        creativeRetentionDays: true,
      },
    });
  }

  // creatives nobody touched since, deleted ones included
  private expiredWhere(
    creativeRetentionDays: number | null,
    before: Date
  ): Prisma.CreativeWhereInput {
    return {
      organization: {
        creativeRetentionDays,
      },
      filesRemovedAt: null,
      updatedAt: {
        lt: before,
      },
      mediaIds: {
        isEmpty: false,
      },
      events: {
        none: {
          createdAt: {
            gte: before,
          },
        },
      },
      // still planned for later
      OR: [{ publishDate: null }, { publishDate: { lt: before } }],
    };
  }

  getExpired(
    retentionDays: number | null,
    before: Date,
    after: string | undefined,
    take: number
  ) {
    return this._creative.model.creative.findMany({
      where: {
        ...this.expiredWhere(retentionDays, before),
        ...(after ? { id: { gt: after } } : {}),
      },
      orderBy: {
        id: 'asc',
      },
      take,
      select: {
        id: true,
        organizationId: true,
        mediaIds: true,
        updatedAt: true,
      },
    });
  }

  // Takes the files off the creative, unless it was changed meanwhile or a
  // post needs them. Returns the ones nothing else uses, they can be deleted
  // from the storage.
  removeFiles(
    creative: {
      id: string;
      organizationId: string;
      mediaIds: string[];
      updatedAt: Date;
    },
    retentionDays: number | null,
    before: Date
  ) {
    const { organizationId } = creative;
    return this._transaction.model.$transaction(
      async (tx) => {
        const files = await tx.media.findMany({
          where: {
            id: {
              in: creative.mediaIds,
            },
            organizationId,
            deletedAt: null,
          },
          select: {
            id: true,
            path: true,
            _count: {
              select: {
                userPicture: true,
                agencies: true,
                oauthApps: true,
              },
            },
          },
        });
        // a post of the API or the assistant has the path with an id of its
        // own, so the name of the file is looked for too
        const marks = (file: (typeof files)[number]) =>
          [file.id, file.path.split('/').pop()].filter((p) => p);
        const allMarks = files.flatMap(marks);

        // posts that go out later or again, and the ones of the same period:
        // a failed one can be tried again
        const post =
          allMarks.length &&
          (await tx.post.findFirst({
            where: {
              organizationId,
              deletedAt: null,
              AND: [
                {
                  OR: [
                    { state: { in: ['QUEUE', 'DRAFT'] } },
                    { intervalInDays: { gt: 0 } },
                    { publishDate: { gte: before } },
                  ],
                },
                {
                  OR: allMarks.flatMap((mark) => [
                    { image: { contains: mark } },
                    { settings: { contains: mark } },
                  ]),
                },
              ],
            },
            select: {
              id: true,
            },
          }));
        if (post) {
          return [];
        }

        const { count } = await tx.creative.updateMany({
          where: {
            ...this.expiredWhere(retentionDays, before),
            id: creative.id,
          },
          data: {
            filesRemovedAt: new Date(),
            mediaIds: [],
            // it keeps its place on the board
            updatedAt: creative.updatedAt,
          },
        });
        if (!count) {
          return [];
        }

        await tx.creativeVersion.updateMany({
          where: {
            creativeId: creative.id,
          },
          data: {
            media: [],
          },
        });
        if (!files.length) {
          return [];
        }

        const ids = files.map((p) => p.id);
        const paths = files.map((p) => p.path);
        const creatives = await tx.creative.findMany({
          where: {
            organizationId,
            mediaIds: {
              hasSome: ids,
            },
          },
          select: {
            mediaIds: true,
          },
        });
        const templates = await tx.sets.findMany({
          where: {
            organizationId,
            OR: allMarks.map((mark) => ({ content: { contains: mark } })),
          },
          select: {
            content: true,
          },
        });
        // other entries of the media library with the same file
        const others = await tx.media.findMany({
          where: {
            id: {
              notIn: ids,
            },
            deletedAt: null,
            OR: [
              { path: { in: paths } },
              { organizationId, thumbnail: { in: paths } },
            ],
          },
          select: {
            path: true,
            thumbnail: true,
          },
        });

        const unused = files.filter(
          (file) =>
            !Object.values(file._count).some((total) => total) &&
            !creatives.some((p) => p.mediaIds.includes(file.id)) &&
            !templates.some((p) =>
              marks(file).some((mark) => p.content.includes(mark!))
            ) &&
            !others.some(
              (p) => p.path === file.path || p.thumbnail === file.path
            )
        );
        await tx.media.updateMany({
          where: {
            id: {
              in: unused.map((p) => p.id),
            },
          },
          data: {
            deletedAt: new Date(),
          },
        });

        return unused.map(({ id, path }) => ({ id, path }));
      },
      { timeout: 30000 }
    );
  }
}
