import { Global, Injectable, Module, OnModuleInit } from '@nestjs/common';
import { TemporalService } from 'nestjs-temporal-core';
import { ioRedis } from '@gitroom/nestjs-libraries/redis/redis.service';

@Injectable()
export class InfiniteWorkflowRegister implements OnModuleInit {
  constructor(private _temporalService: TemporalService) {}

  async onModuleInit(): Promise<void> {
    if (!!process.env.RUN_CRON) {
      try {
        await this._temporalService.client
          ?.getRawClient()
          ?.workflow?.start('missingPostWorkflow', {
            workflowId: 'missing-post-workflow',
            taskQueue: 'main',
          });
      } catch (err) {}

      try {
        await this._temporalService.client
          ?.getRawClient()
          ?.workflow?.start('automationCleanupWorkflow', {
            workflowId: 'automation-cleanup-workflow',
            taskQueue: 'main',
          });
      } catch (err) {}

      try {
        await this._temporalService.client
          ?.getRawClient()
          ?.workflow?.start('loginExpiryWarningWorkflow', {
            workflowId: 'login-expiry-warning-workflow',
            taskQueue: 'main',
          });
      } catch (err) {}

      try {
        await this._temporalService.client
          ?.getRawClient()
          ?.workflow?.start('connectionCheckWorkflow', {
            workflowId: 'connection-check-workflow',
            taskQueue: 'main',
          });
      } catch (err) {}

      // once: the redis key keeps later restarts from running it again
      try {
        if (
          await ioRedis.set('connection-recheck:v1', '1', 'EX', 31536000, 'NX')
        ) {
          await this._temporalService.client
            ?.getRawClient()
            ?.workflow?.start('connectionRecheckWorkflow', {
              workflowId: 'connection-recheck-workflow',
              taskQueue: 'main',
            })
            .catch(async (err) => {
              await ioRedis.del('connection-recheck:v1');
              throw err;
            });
        }
      } catch (err) {}
    }
  }
}

@Global()
@Module({
  imports: [],
  controllers: [],
  providers: [InfiniteWorkflowRegister],
  get exports() {
    return this.providers;
  },
})
export class InfiniteWorkflowRegisterModule {}
