import { Context } from '@temporalio/activity';
import { CancelledFailure } from '@temporalio/common';
import { ActivityInterceptors } from '@temporalio/worker';
import { errorLogRecorder } from '@gitroom/nestjs-libraries/database/prisma/logs/error.log.service';

// the organization / platform of an activity, when one of its arguments
// carries them (an integration, a post, a list of posts...). The arguments
// themselves are never stored: they can hold tokens.
const findInArgs = (args: unknown[], key: string): string | undefined => {
  for (const arg of args) {
    const item = Array.isArray(arg) ? arg[0] : arg;
    if (item && typeof item === 'object' && typeof (item as any)[key] === 'string') {
      return (item as any)[key];
    }
  }
  return undefined;
};

// Every activity that fails goes to the error log (source "worker"), the
// error is then thrown as before so Temporal retries / fails it the same way
export const errorLogActivityInterceptor = (
  ctx: Context
): ActivityInterceptors => ({
  inbound: {
    async execute(input, next) {
      try {
        return await next(input);
      } catch (err: any) {
        try {
          if (!(err instanceof CancelledFailure)) {
            errorLogRecorder.service
              ?.record({
                source: 'worker',
                message: `${ctx.info.activityType}: ${
                  err?.message || String(err)
                }`,
                stack: err?.stack,
                organizationId: findInArgs(input.args, 'organizationId'),
                platform: findInArgs(input.args, 'providerIdentifier'),
                extra: {
                  activity: ctx.info.activityType,
                  workflow: ctx.info.workflowType,
                  workflowId: ctx.info.workflowExecution?.workflowId,
                  taskQueue: ctx.info.taskQueue,
                  attempt: ctx.info.attempt,
                  errorType: err?.type || err?.name,
                },
              })
              .catch(() => {});
          }
        } catch (recordError) {
          /** recording must never change how the activity fails **/
        }
        throw err;
      }
    },
  },
});
