import { proxyActivities } from '@temporalio/workflow';
import type { IntegrationsActivity } from '@gitroom/orchestrator/activities/integrations.activity';

const { recheckMarkedChannels } = proxyActivities<IntegrationsActivity>({
  startToCloseTimeout: '30 minute',
  taskQueue: 'main',
  retry: {
    maximumAttempts: 3,
    backoffCoefficient: 1,
    initialInterval: '2 minutes',
  },
});

// Once after an update: removes the reconnect mark from channels whose stored
// login works (the first daily check marked Instagram channels by mistake).
export async function connectionRecheckWorkflow() {
  let cursor: string | null = null;
  do {
    cursor = await recheckMarkedChannels({
      cursor: cursor || undefined,
    });
  } while (cursor);
}
