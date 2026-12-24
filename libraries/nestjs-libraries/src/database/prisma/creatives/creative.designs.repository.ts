import { Prisma } from '@prisma/client';
import { PrismaRepository } from '@gitroom/nestjs-libraries/database/prisma/prisma.service';
import { Injectable } from '@nestjs/common';

const designSelect = {
  id: true,
  organizationId: true,
  customerId: true,
  createdById: true,
  prompt: true,
  method: true,
  width: true,
  height: true,
  html: true,
  images: true,
  path: true,
  mediaId: true,
  error: true,
  layoutName: true,
  createdAt: true,
};

// never the file itself, it is large
const fontSelect = {
  id: true,
  family: true,
  weight: true,
  italic: true,
};

export type DesignRow = Prisma.CreativeDesignGetPayload<{
  select: typeof designSelect;
}>;

@Injectable()
export class CreativeDesignsRepository {
  constructor(
    private _creativeDesign: PrismaRepository<'creativeDesign'>,
    private _creativeFont: PrismaRepository<'creativeFont'>,
    private _customer: PrismaRepository<'customer'>,
    private _media: PrismaRepository<'media'>,
    private _integration: PrismaRepository<'integration'>
  ) {}

  createDesign(data: Prisma.CreativeDesignUncheckedCreateInput) {
    return this._creativeDesign.model.creativeDesign.create({
      data,
      select: designSelect,
    });
  }

  getDesign(orgId: string, id: string) {
    return this._creativeDesign.model.creativeDesign.findFirst({
      where: {
        id,
        organizationId: orgId,
      },
      select: designSelect,
    });
  }

  updateDesign(id: string, data: Prisma.CreativeDesignUncheckedUpdateInput) {
    return this._creativeDesign.model.creativeDesign.update({
      where: {
        id,
      },
      data,
      select: designSelect,
    });
  }

  getLayouts(orgId: string, customerIds: (string | null)[]) {
    return this._creativeDesign.model.creativeDesign.findMany({
      where: {
        organizationId: orgId,
        layoutName: { not: null },
        OR: customerIds.map((customerId) => ({ customerId })),
      },
      orderBy: {
        createdAt: 'desc',
      },
      take: 50,
      select: {
        id: true,
        customerId: true,
        createdById: true,
        layoutName: true,
        width: true,
        height: true,
        path: true,
      },
    });
  }

  // false when it was saved in the meantime
  async setMedia(id: string, mediaId: string, before: string | null) {
    const { count } =
      await this._creativeDesign.model.creativeDesign.updateMany({
        where: {
          id,
          mediaId: before,
        },
        data: {
          mediaId,
        },
      });
    return !!count;
  }

  // the photos in the designs that are kept
  getKeptImages(orgIds: string[], after: Date) {
    return this._creativeDesign.model.creativeDesign.findMany({
      where: {
        organizationId: {
          in: orgIds,
        },
        OR: [{ createdAt: { gte: after } }, { layoutName: { not: null } }],
      },
      select: {
        images: true,
      },
    });
  }

  // the ones the AI makes, or with the ones that only get other texts too
  countWorking(orgId: string, after: Date, withFilled = false) {
    return this._creativeDesign.model.creativeDesign.count({
      where: {
        organizationId: orgId,
        path: null,
        error: null,
        ...(withFilled ? {} : { html: null }),
        createdAt: {
          gt: after,
        },
      },
    });
  }

  getOldDesigns(before: Date, take: number) {
    return this._creativeDesign.model.creativeDesign.findMany({
      where: {
        createdAt: {
          lt: before,
        },
        layoutName: null,
      },
      take,
      select: designSelect,
    });
  }

  deleteDesigns(ids: string[]) {
    return this._creativeDesign.model.creativeDesign.deleteMany({
      where: {
        id: {
          in: ids,
        },
      },
    });
  }

  getBrand(orgId: string, customerId: string) {
    return this._customer.model.customer.findFirst({
      where: {
        id: customerId,
        orgId,
        deletedAt: null,
      },
      select: {
        name: true,
        website: true,
        about: true,
        brandNotes: true,
        logoId: true,
        logoDarkId: true,
        brandColors: true,
        headingFont: true,
        textFont: true,
        fonts: {
          orderBy: {
            createdAt: 'asc',
          },
          select: fontSelect,
        },
      },
    });
  }

  // the chosen channels, and the clients they belong to
  getChannels(orgId: string, ids: string[]) {
    return this._integration.model.integration.findMany({
      where: {
        id: { in: ids },
        organizationId: orgId,
        deletedAt: null,
        disabled: false,
      },
      orderBy: {
        createdAt: 'asc',
      },
      select: {
        id: true,
        name: true,
        customName: true,
        providerIdentifier: true,
        additionalSettings: true,
        customer: {
          select: {
            id: true,
            name: true,
            deletedAt: true,
            website: true,
            about: true,
            brandNotes: true,
            brandColors: true,
            headingFont: true,
            textFont: true,
          },
        },
      },
    });
  }

  updateBrand(
    orgId: string,
    customerId: string,
    data: {
      logoId?: string | null;
      logoDarkId?: string | null;
      brandColors?: string[];
      headingFont?: string | null;
      textFont?: string | null;
    }
  ) {
    return this._customer.model.customer.update({
      where: {
        id: customerId,
        orgId,
      },
      data,
      select: {
        id: true,
      },
    });
  }

  getImages(orgId: string, ids: string[]) {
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
      },
    });
  }

  addFont(data: Prisma.CreativeFontUncheckedCreateInput) {
    return this._creativeFont.model.creativeFont.create({
      data,
      select: fontSelect,
    });
  }

  countFonts(orgId: string, customerId: string) {
    return this._creativeFont.model.creativeFont.count({
      where: {
        organizationId: orgId,
        customerId,
      },
    });
  }

  getFontFiles(orgId: string, customerId: string) {
    return this._creativeFont.model.creativeFont.findMany({
      where: {
        organizationId: orgId,
        customerId,
      },
      select: {
        ...fontSelect,
        mime: true,
        data: true,
      },
    });
  }

  deleteFont(orgId: string, customerId: string, id: string) {
    return this._creativeFont.model.creativeFont.deleteMany({
      where: {
        id,
        organizationId: orgId,
        customerId,
      },
    });
  }
}
