import {
  continueAsNew,
  proxyActivities,
  sleep,
  workflowInfo,
} from '@temporalio/workflow';
import type { IntegrationsActivity } from '@gitroom/orchestrator/activities/integrations.activity';

const { checkConnections } = proxyActivities<IntegrationsActivity>({
  startToCloseTimeout: '30 minute',
  taskQueue: 'main',
  retry: {
    maximumAttempts: 3,
    backoffCoefficient: 1,
    initialInterval: '2 minutes',
  },
});

// Daily: the login of every live channel whose platform can check it without
// posting is checked, so a dead login gets its red mark (and its admins are
// told) before a scheduled post fails on it.
export async function connectionCheckWorkflow() {
  let loops = 0;
  while (true) {
    // one page of channels an activity, a failed day is tried again the
    // next day and the workflow keeps going
    try {
      let cursor: string | null = null;
      do {
        cursor = await checkConnections({
          cursor: cursor || undefined,
        });
      } while (cursor);
    } catch (err) {
      /** the next day **/
    }

    await sleep('1 day');

    // keep the history small
    if (++loops >= 30 || workflowInfo().continueAsNewSuggested) {
      return await continueAsNew<typeof connectionCheckWorkflow>();
    }
  }
}
