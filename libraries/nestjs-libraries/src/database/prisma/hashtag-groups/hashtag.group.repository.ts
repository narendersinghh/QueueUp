import { PrismaRepository } from '@gitroom/nestjs-libraries/database/prisma/prisma.service';
import { Injectable } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { HashtagGroupDto } from '@gitroom/nestjs-libraries/dtos/hashtag-groups/hashtag.group.dto';

@Injectable()
export class HashtagGroupRepository {
  constructor(
    private _hashtagGroup: PrismaRepository<'hashtagGroup'>,
    private _customers: PrismaRepository<'customer'>
  ) {}

  // with a customer: the groups of all the customers and the ones of this customer
  getHashtagGroups(orgId: string, customerId?: string) {
    return this._hashtagGroup.model.hashtagGroup.findMany({
      where: {
        organizationId: orgId,
        deletedAt: null,
        ...(customerId
          ? { OR: [{ customerId: null }, { customerId }] }
          : {}),
      },
      select: {
        id: true,
        name: true,
        hashtags: true,
        customerId: true,
        customer: {
          select: {
            id: true,
            name: true,
          },
        },
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  getCustomer(orgId: string, customerId: string) {
    return this._customers.model.customer.findFirst({
      where: { id: customerId, orgId, deletedAt: null },
      select: { id: true },
    });
  }

  async createOrUpdateHashtagGroup(
    orgId: string,
    body: HashtagGroupDto,
    id?: string
  ) {
    const values = {
      organizationId: orgId,
      customerId: body.customerId || null,
      name: body.name,
      hashtags: body.hashtags.join(' '),
    };

    return this._hashtagGroup.model.hashtagGroup.upsert({
      where: { id: id || uuidv4(), organizationId: orgId, deletedAt: null },
      update: values,
      create: values,
      select: { id: true },
    });
  }

  deleteHashtagGroup(orgId: string, id: string) {
    return this._hashtagGroup.model.hashtagGroup.update({
      where: { id, organizationId: orgId, deletedAt: null },
      data: { deletedAt: new Date() },
      select: { id: true },
    });
  }
}
