import { PrismaRepository } from '@gitroom/nestjs-libraries/database/prisma/prisma.service';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { SaveMediaInformationDto } from '@gitroom/nestjs-libraries/dtos/media/save.media.information.dto';
import {
  MediaTypeFilter,
  NO_CLIENT,
} from '@gitroom/nestjs-libraries/dtos/media/media.library.dto';

const PAGE_SIZE = 18;
// how many posts are read, and how many files are looked up, in one query
const BATCH_SIZE = 2000;
// fewer, the whole texts are read
const USAGE_BATCH_SIZE = 500;

export interface MediaFilters {
  // a client, or NO_CLIENT for the files that belong to none
  customer?: string;
  integration?: string;
  type?: MediaTypeFilter;
}

interface MediaRow {
  id: string;
  path: string;
  createdAt: Date;
}

// what can have a file of the media library, besides the media itself
type FileOwner =
  | 'post'
  | 'comments'
  | 'creative'
  | 'creativeDesign'
  | 'customer'
  | 'integration'
  | 'sets'
  | 'signatures'
  | 'autoPost'
  | 'plugs'
  | 'automation'
  | 'clipping'
  | 'announcement'
  | 'instanceSetting';

// How a file is recognized anywhere: its name without the extension. Every
// name the storage gives fits, null for one that can't be looked for
export const fileMark = (path: string) => {
  const mark = path.split(/[?#]/)[0].split('/').pop()!.split('.')[0];
  return /^[\w-]{8,}$/.test(mark) ? mark : null;
};

@Injectable()
export class MediaRepository {
  constructor(
    private _media: PrismaRepository<'media'>,
    private _post: PrismaRepository<'post'>,
    private _creative: PrismaRepository<'creative'>,
    private _integration: PrismaRepository<'integration'>,
    private _customer: PrismaRepository<'customer'>,
    private _owners: PrismaRepository<FileOwner>
  ) {}

  saveFile(org: string, fileName: string, filePath: string, originalName?: string) {
    return this._media.model.media.create({
      data: {
        organization: {
          connect: {
            id: org,
          },
        },
        name: fileName,
        path: filePath,
        originalName: originalName || null,
      },
      select: {
        id: true,
        name: true,
        originalName: true,
        path: true,
        thumbnail: true,
        alt: true,
        status: true,
      },
    });
  }

  startProcessing(org: string, id: string) {
    return this._media.model.media.update({
      where: { id, organizationId: org },
      data: { status: 'processing', processingError: null },
      select: { id: true, status: true },
    });
  }

  finishProcessing(
    org: string,
    id: string,
    data: { name?: string; path?: string; fileSize?: number; error?: string }
  ) {
    return this._media.model.media.update({
      where: { id, organizationId: org },
      data: {
        ...(data.name ? { name: data.name } : {}),
        ...(data.path ? { path: data.path } : {}),
        ...(data.fileSize ? { fileSize: data.fileSize } : {}),
        status: data.error ? 'failed' : 'ready',
        processingError: data.error || null,
      },
      select: { id: true, status: true },
    });
  }

  getMediaStatus(org: string, id: string) {
    return this._media.model.media.findFirst({
      where: {
        id,
        organizationId: org,
        deletedAt: null,
      },
      select: {
        id: true,
        name: true,
        originalName: true,
        path: true,
        thumbnail: true,
        alt: true,
        status: true,
        processingError: true,
      },
    });
  }

  getMediaById(id: string) {
    return this._media.model.media.findUnique({
      where: {
        id,
      },
    });
  }

  deleteMedia(org: string, id: string) {
    return this._media.model.media.update({
      where: {
        id,
        organizationId: org,
      },
      data: {
        deletedAt: new Date(),
      },
    });
  }

  // every row in batches, by id
  private async *readAll<T extends { id: string }>(
    read: (id: { gt: string }) => Promise<T[]>
  ) {
    let after = '';
    while (true) {
      const rows = await read({ gt: after });
      yield rows;
      if (rows.length < USAGE_BATCH_SIZE) {
        return;
      }
      after = rows[rows.length - 1].id;
    }
  }

  // deleted before that date, and not the picture of a user, agency or app or
  // the logo of a workspace
  private oldWhere(before: Date): Prisma.MediaWhereInput {
    return {
      deletedAt: { lt: before },
      userPicture: { none: {} },
      agencies: { none: {} },
      oauthApps: { none: {} },
      organizationLogos: { none: {} },
    };
  }

  // the opposite of oldWhere. Not written as NOT, that leaves out the rows
  // without a deletedAt
  private keptWhere(before: Date): Prisma.MediaWhereInput {
    return {
      OR: [
        { deletedAt: null },
        { deletedAt: { gte: before } },
        { userPicture: { some: {} } },
        { agencies: { some: {} } },
        { oauthApps: { some: {} } },
        { organizationLogos: { some: {} } },
      ],
    };
  }

  async getOldDeleted(before: Date) {
    const files: { id: string; path: string; thumbnail: string | null }[] = [];
    for await (const rows of this.readAll((id) =>
      this._media.model.media.findMany({
        where: { id, ...this.oldWhere(before) },
        orderBy: { id: 'asc' },
        take: USAGE_BATCH_SIZE,
        select: { id: true, path: true, thumbnail: true },
      })
    )) {
      files.push(...rows);
    }
    return files;
  }

  deleteOld(id: string, before: Date) {
    return this._media.model.media.deleteMany({
      where: { id, ...this.oldWhere(before) },
    });
  }

  // Which of these marks (the id of a media or its fileMark) are used by
  // anything in any organization. Everything is read once, that is a lot less
  // work than a search for every file
  async getUsedMarks(marks: Set<string>, before: Date) {
    const used = new Set<string>();
    const {
      post,
      comments,
      creative,
      creativeDesign,
      customer,
      integration,
      sets,
      signatures,
      autoPost,
      plugs,
      automation,
      clipping,
      announcement,
      instanceSetting,
    } = this._owners.model;
    const page = {
      orderBy: { id: 'asc' as const },
      take: USAGE_BATCH_SIZE,
    };
    const sources: ((id: { gt: string }) => Promise<{ id: string }[]>)[] = [
      // the other entries of the media library
      (id) =>
        this._media.model.media.findMany({
          where: { id, ...this.keptWhere(before) },
          select: { id: true, path: true, thumbnail: true },
          ...page,
        }),
      // published ones too, they are still shown in the calendar
      (id) =>
        post.findMany({
          where: { id, deletedAt: null },
          select: { id: true, content: true, image: true, settings: true },
          ...page,
        }),
      (id) =>
        comments.findMany({
          where: { id, deletedAt: null },
          select: { id: true, content: true },
          ...page,
        }),
      (id) =>
        creative.findMany({
          where: { id, deletedAt: null },
          select: {
            id: true,
            brief: true,
            mediaIds: true,
            versions: { select: { content: true, media: true, note: true } },
            events: { select: { message: true } },
          },
          ...page,
        }),
      (id) =>
        creativeDesign.findMany({
          where: { id },
          select: {
            id: true,
            html: true,
            images: true,
            path: true,
            mediaId: true,
          },
          ...page,
        }),
      (id) =>
        customer.findMany({
          where: { id },
          select: {
            id: true,
            logoId: true,
            logoDarkId: true,
            website: true,
            about: true,
            brandNotes: true,
          },
          ...page,
        }),
      (id) =>
        integration.findMany({
          where: { id },
          select: { id: true, picture: true, additionalSettings: true },
          ...page,
        }),
      (id) =>
        sets.findMany({
          where: { id },
          select: { id: true, content: true },
          ...page,
        }),
      (id) =>
        signatures.findMany({
          where: { id, deletedAt: null },
          select: { id: true, content: true },
          ...page,
        }),
      (id) =>
        autoPost.findMany({
          where: { id, deletedAt: null },
          select: { id: true, content: true },
          ...page,
        }),
      (id) =>
        plugs.findMany({
          where: { id },
          select: { id: true, data: true },
          ...page,
        }),
      (id) =>
        automation.findMany({
          where: { id, deletedAt: null },
          select: { id: true, data: true },
          ...page,
        }),
      (id) =>
        clipping.findMany({
          where: { id, deletedAt: null },
          select: {
            id: true,
            url: true,
            thumbnail: true,
            clips: { select: { mediaId: true, path: true, thumbnail: true } },
          },
          ...page,
        }),
      (id) =>
        announcement.findMany({
          where: { id },
          select: { id: true, description: true },
          ...page,
        }),
    ];

    const collect = (rows: unknown) => {
      // an address can be inside of another one, encoded
      const text = JSON.stringify(rows).replace(/%2F/gi, '/');
      for (const [word] of text.matchAll(/[\w-]{8,}/g)) {
        if (marks.has(word)) {
          used.add(word);
        }
      }
    };
    for (const source of sources) {
      for await (const rows of this.readAll(source)) {
        collect(rows);
      }
    }
    // the texts of the legal pages
    collect(await instanceSetting.findMany({ select: { value: true } }));

    return used;
  }

  saveMediaInformation(org: string, data: SaveMediaInformationDto) {
    return this._media.model.media.update({
      where: {
        id: data.id,
        organizationId: org,
      },
      data: {
        alt: data.alt,
        thumbnail: data.thumbnail,
        thumbnailTimestamp: data.thumbnailTimestamp,
      },
      select: {
        id: true,
        name: true,
        originalName: true,
        alt: true,
        thumbnail: true,
        path: true,
        thumbnailTimestamp: true,
      },
    });
  }

  getCustomer(org: string, id: string) {
    return this._customer.model.customer.findFirst({
      where: {
        id,
        orgId: org,
        deletedAt: null,
      },
      select: {
        id: true,
      },
    });
  }

  changeCustomer(org: string, ids: string[], customerId: string | null) {
    return this._media.model.media.updateMany({
      where: {
        id: {
          in: ids,
        },
        organizationId: org,
        deletedAt: null,
      },
      data: {
        customerId,
      },
    });
  }

  // the latest posts and creatives with this file
  async getUsage(org: string, media: { id: string; path: string }) {
    const [posts, creatives] = await Promise.all([
      this._post.model.post.findMany({
        where: {
          organizationId: org,
          deletedAt: null,
          // a post of the API has the path with an id of its own
          OR: [media.id, media.path].flatMap((mark) => [
            { image: { contains: mark } },
            { settings: { contains: mark } },
          ]),
        },
        orderBy: {
          publishDate: 'desc',
        },
        // a thread is one post
        distinct: ['group', 'integrationId'],
        take: 10,
        select: {
          id: true,
          publishDate: true,
          state: true,
          integration: {
            select: {
              id: true,
              name: true,
              customName: true,
              picture: true,
              providerIdentifier: true,
            },
          },
        },
      }),
      this._creative.model.creative.findMany({
        where: {
          organizationId: org,
          deletedAt: null,
          mediaIds: {
            has: media.id,
          },
        },
        orderBy: {
          updatedAt: 'desc',
        },
        take: 10,
        select: {
          id: true,
          title: true,
          status: true,
        },
      }),
    ]);

    return { posts, creatives };
  }

  getMediaDetails(org: string, id: string) {
    return this._media.model.media.findFirst({
      where: {
        id,
        organizationId: org,
        deletedAt: null,
      },
      select: {
        id: true,
        path: true,
        alt: true,
        fileSize: true,
        customerId: true,
      },
    });
  }

  private typeWhere(type?: MediaTypeFilter): Prisma.MediaWhereInput {
    const has = (extension: string) => ({
      path: { contains: extension, mode: 'insensitive' as const },
    });
    switch (type) {
      case 'video':
        return has('.mp4');
      case 'image':
        return { NOT: [has('.mp4'), has('.pdf')] };
      case 'document':
        return has('.pdf');
      case 'image-static':
        return { OR: ['.jpg', '.jpeg', '.png'].map(has) };
      default:
        return {};
    }
  }

  // files are saved as { id, path, thumbnail? }, in the settings of a post at
  // any depth
  private collectFiles(value: any, ids: Set<string>, paths: Set<string>) {
    if (!value || typeof value !== 'object') {
      return;
    }
    if (typeof value.path === 'string') {
      paths.add(value.path);
      if (typeof value.id === 'string') {
        ids.add(value.id);
      }
      if (typeof value.thumbnail === 'string') {
        paths.add(value.thumbnail);
      }
    }
    for (const child of Object.values(value)) {
      this.collectFiles(child, ids, paths);
    }
  }

  // every file in the posts of these channels and in these creatives
  private async getUsedFiles(
    org: string,
    integrations: string[],
    creativeWhere: Prisma.CreativeWhereInput
  ) {
    const ids = new Set<string>();
    const paths = new Set<string>();

    let after: string | undefined;
    do {
      const posts: {
        id: string;
        image: string | null;
        settings: string | null;
      }[] = await this._post.model.post.findMany({
        where: {
          organizationId: org,
          integrationId: {
            in: integrations,
          },
          deletedAt: null,
          OR: [
            { image: { contains: '"path"' } },
            { settings: { contains: '"path"' } },
          ],
          ...(after ? { id: { gt: after } } : {}),
        },
        orderBy: {
          id: 'asc',
        },
        take: BATCH_SIZE,
        select: {
          id: true,
          image: true,
          settings: true,
        },
      });
      for (const json of posts.flatMap((p) => [p.image, p.settings])) {
        try {
          this.collectFiles(JSON.parse(json || 'null'), ids, paths);
        } catch (err) {
          /** old posts can have something else in it **/
        }
      }
      after =
        posts.length === BATCH_SIZE ? posts[posts.length - 1].id : undefined;
    } while (after);

    const creatives = await this._creative.model.creative.findMany({
      where: {
        organizationId: org,
        deletedAt: null,
        ...creativeWhere,
      },
      select: {
        mediaIds: true,
        versions: {
          select: {
            media: true,
          },
        },
      },
    });
    for (const creative of creatives) {
      creative.mediaIds.forEach((id) => ids.add(id));
      this.collectFiles(creative.versions, ids, paths);
    }

    return { ids, paths };
  }

  private findRows(where: Prisma.MediaWhereInput[]): Promise<MediaRow[]> {
    return this._media.model.media.findMany({
      where: {
        AND: where,
      },
      select: {
        id: true,
        path: true,
        createdAt: true,
      },
    });
  }

  // in batches, a query can't have more than 32767 values
  private async findUsedRows(
    where: Prisma.MediaWhereInput,
    used: { ids: Set<string>; paths: Set<string> }
  ) {
    const rows: MediaRow[] = [];
    for (const field of ['id', 'path'] as const) {
      const values = [...(field === 'id' ? used.ids : used.paths)];
      for (let i = 0; i < values.length; i += BATCH_SIZE) {
        rows.push(
          ...(await this.findRows([
            where,
            { [field]: { in: values.slice(i, i + BATCH_SIZE) } },
          ]))
        );
      }
    }
    return rows;
  }

  private async getChannelRows(
    org: string,
    where: Prisma.MediaWhereInput,
    integration: string
  ) {
    return this.findUsedRows(
      where,
      await this.getUsedFiles(org, [integration], {
        channels: { some: { integrationId: integration } },
      })
    );
  }

  private async getCustomerRows(
    org: string,
    where: Prisma.MediaWhereInput,
    customer: string
  ) {
    const noClient = customer === NO_CLIENT;
    // a deleted client counts as no client
    const client = noClient ? { deletedAt: null as Date | null } : { id: customer };
    const integrations = await this._integration.model.integration.findMany({
      where: {
        organizationId: org,
        customer: client,
      },
      select: {
        id: true,
      },
    });
    const used = await this.getUsedFiles(
      org,
      integrations.map((p) => p.id),
      {
        OR: [
          { customer: client },
          { channels: { some: { integration: { customer: client } } } },
        ],
      }
    );

    if (noClient) {
      const rows = await this.findRows([
        where,
        {
          OR: [
            { customerId: null },
            { customer: { deletedAt: { not: null } } },
          ],
        },
      ]);
      return rows.filter((p) => !used.ids.has(p.id) && !used.paths.has(p.path));
    }

    return [
      ...(await this.findRows([where, { customerId: customer }])),
      ...(await this.findUsedRows(where, used)),
    ];
  }

  // The files of a client and/or a channel, newest first
  private async getFilteredIds(
    org: string,
    where: Prisma.MediaWhereInput,
    { customer, integration }: MediaFilters
  ) {
    const [first, second] = await Promise.all([
      ...(customer ? [this.getCustomerRows(org, where, customer)] : []),
      ...(integration ? [this.getChannelRows(org, where, integration)] : []),
    ]);
    const both = second && new Set(second.map((p) => p.id));
    const rows = new Map(
      first.filter((p) => !both || both.has(p.id)).map((p) => [p.id, p])
    );

    return [...rows.values()]
      .sort(
        (a, b) =>
          b.createdAt.getTime() - a.createdAt.getTime() ||
          a.id.localeCompare(b.id)
      )
      .map((p) => p.id);
  }

  async getMedia(
    org: string,
    page: number,
    search?: string,
    filters: MediaFilters = {}
  ) {
    const pageNum = (page || 1) - 1;
    const trimmedSearch = search?.trim();
    const where: Prisma.MediaWhereInput = {
      organizationId: org,
      deletedAt: null,
      // still being normalized: it shows up once the workflow releases it
      status: { not: 'processing' },
      ...(trimmedSearch
        ? {
            originalName: {
              contains: trimmedSearch,
              mode: 'insensitive' as const,
            },
          }
        : {}),
      ...this.typeWhere(filters.type),
    };

    const ids =
      filters.customer || filters.integration
        ? await this.getFilteredIds(org, where, filters)
        : undefined;
    const total = ids
      ? ids.length
      : await this._media.model.media.count({ where });
    const results = await this._media.model.media.findMany({
      where: ids
        ? {
            organizationId: org,
            id: {
              in: ids.slice(pageNum * PAGE_SIZE, (pageNum + 1) * PAGE_SIZE),
            },
          }
        : where,
      orderBy: {
        createdAt: 'desc',
      },
      select: {
        id: true,
        name: true,
        originalName: true,
        path: true,
        thumbnail: true,
        alt: true,
        thumbnailTimestamp: true,
        createdAt: true,
        customerId: true,
      },
      ...(ids ? {} : { skip: pageNum * PAGE_SIZE, take: PAGE_SIZE }),
    });

    return {
      pages: Math.ceil(total / PAGE_SIZE),
      total,
      results,
    };
  }
}
