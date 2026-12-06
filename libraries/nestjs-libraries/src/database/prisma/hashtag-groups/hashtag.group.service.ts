import { HttpException, Injectable } from '@nestjs/common';
import { HashtagGroupRepository } from '@gitroom/nestjs-libraries/database/prisma/hashtag-groups/hashtag.group.repository';
import { HashtagGroupDto } from '@gitroom/nestjs-libraries/dtos/hashtag-groups/hashtag.group.dto';

@Injectable()
export class HashtagGroupService {
  constructor(private _hashtagGroupRepository: HashtagGroupRepository) {}

  getHashtagGroups(orgId: string, customerId?: string) {
    return this._hashtagGroupRepository.getHashtagGroups(orgId, customerId);
  }

  async createOrUpdateHashtagGroup(
    orgId: string,
    body: HashtagGroupDto,
    id?: string
  ) {
    // a group can only belong to a customer of the same organization
    if (
      body.customerId &&
      !(await this._hashtagGroupRepository.getCustomer(orgId, body.customerId))
    ) {
      throw new HttpException('Customer not found', 404);
    }

    return this._hashtagGroupRepository.createOrUpdateHashtagGroup(
      orgId,
      body,
      id
    );
  }

  deleteHashtagGroup(orgId: string, id: string) {
    return this._hashtagGroupRepository.deleteHashtagGroup(orgId, id);
  }
}
