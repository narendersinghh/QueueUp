import { Injectable } from '@nestjs/common';
import { Activity, ActivityMethod } from 'nestjs-temporal-core';
import { IntegrationService } from '@gitroom/nestjs-libraries/database/prisma/integrations/integration.service';
import { Integration } from '@prisma/client';
import { RefreshIntegrationService } from '@gitroom/nestjs-libraries/integrations/refresh.integration.service';
import { PostsService } from '@gitroom/nestjs-libraries/database/prisma/posts/posts.service';

@Injectable()
@Activity()
export class IntegrationsActivity {
  constructor(
    private _integrationService: IntegrationService,
    private _refreshIntegrationService: RefreshIntegrationService,
    private _postsService: PostsService
  ) {}

  @ActivityMethod()
  async getIntegrationsById(id: string, orgId: string) {
    return this._integrationService.getIntegrationById(orgId, id);
  }

  async refreshToken(integration: Integration) {
    return this._refreshIntegrationService.refresh(
      await this._integrationService.decryptTokens(integration)
    );
  }

  @ActivityMethod()
  async encryptStoredTokens(afterId?: string) {
    return this._integrationService.encryptStoredTokens(afterId);
  }

  // One page of organizations, the cursor of the next one or null
  @ActivityMethod()
  async sendLoginExpiryWarnings({ cursor }: { cursor?: string }) {
    return this._integrationService.sendLoginExpiryWarnings(cursor);
  }

  // One page of channels, the cursor of the next one or null
  @ActivityMethod()
  async checkConnections({ cursor }: { cursor?: string }) {
    return this._postsService.checkConnections(cursor);
  }

  // One page of channels, the cursor of the next one or null
  @ActivityMethod()
  async recheckMarkedChannels({ cursor }: { cursor?: string }) {
    return this._postsService.recheckMarkedChannels(cursor);
  }
}
