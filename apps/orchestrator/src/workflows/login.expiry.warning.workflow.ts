import {
  continueAsNew,
  proxyActivities,
  sleep,
  workflowInfo,
} from '@temporalio/workflow';
import type { IntegrationsActivity } from '@gitroom/orchestrator/activities/integrations.activity';

const { sendLoginExpiryWarnings } = proxyActivities<IntegrationsActivity>({
  startToCloseTimeout: '30 minute',
  taskQueue: 'main',
  retry: {
    maximumAttempts: 3,
    backoffCoefficient: 1,
    initialInterval: '2 minutes',
  },
});

// Daily: the organizations are warned about the channels whose login expires
// soon and cannot be refreshed, or that were disconnected. Every channel is
// warned once per login, the activity remembers what it sent.
export async function loginExpiryWarningWorkflow() {
  let loops = 0;
  while (true) {
    // one page of organizations an activity, a failed day is tried again
    // the next day and the workflow keeps going
    try {
      let cursor: string | null = null;
      do {
        cursor = await sendLoginExpiryWarnings({
          cursor: cursor || undefined,
        });
      } while (cursor);
    } catch (err) {
      /** the next day **/
    }

    await sleep('1 day');

    // keep the history small
    if (++loops >= 30 || workflowInfo().continueAsNewSuggested) {
      return await continueAsNew<typeof loginExpiryWarningWorkflow>();
    }
  }
}
