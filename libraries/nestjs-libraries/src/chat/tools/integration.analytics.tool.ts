import { AgentToolInterface } from '@gitroom/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import {
  AnalyticsProblem,
  IntegrationService,
} from '@gitroom/nestjs-libraries/database/prisma/integrations/integration.service';
import { IntegrationManager } from '@gitroom/nestjs-libraries/integrations/integration.manager';
import { checkAuth } from '@gitroom/nestjs-libraries/chat/auth.context';

// The page draws every day of a metric, the assistant only talks about it: a
// long list becomes its highlights
export const analyticsForAssistant = ({ output }: any) => ({
  type: 'json',
  value: !output.analytics
    ? output
    : {
        analytics: output.analytics.map(({ data, ...metric }: any) => {
          if (data.length <= 7) {
            return { ...metric, data };
          }
          const sorted = [...data].sort(
            (a: any, b: any) => Number(a.total) - Number(b.total)
          );
          return {
            ...metric,
            days: data.length,
            first: data[0],
            last: data[data.length - 1],
            lowest: sorted[0],
            highest: sorted[sorted.length - 1],
          };
        }),
      },
});

// Why there are no numbers, for the assistant to pass on
export const analyticsProblemText = (problem: AnalyticsProblem) =>
  [
    problem.message ||
      (problem.reconnect ? '' : 'The platform did not give the numbers.'),
    problem.reconnect ? 'The channel has to be reconnected.' : '',
  ]
    .filter(Boolean)
    .join(' ');

@Injectable()
export class IntegrationAnalyticsTool implements AgentToolInterface {
  constructor(
    private _integrationService: IntegrationService,
    private _integrationManager: IntegrationManager
  ) {}
  name = 'integrationAnalyticsTool';
  job = 'analytics' as const;
  optionalOnSelfHosted = true;

  run() {
    return createTool({
      id: 'integrationAnalyticsTool',
      mcp: {
        annotations: {
          title: 'Channel Analytics',
          readOnlyHint: false,
          destructiveHint: true,
          idempotentHint: true,
          openWorldHint: true,
        },
      },
      description: `
Get the analytics of one channel (integration) for the last days, for example followers, impressions and engagement (the same data as the "Channel Analytics" API endpoint).
Pass the channel "id" from the integrationList tool.
The metrics differ per platform - each one has a "label" and a list of data points.
The data is loaded from the platform and kept for up to an hour, so calling again within the hour returns the same numbers.
Some platforms (X) charge for every read: the result then contains output.errors that says so. Ask the user first, and only after a yes call again with paidConfirmed true.
An empty list means the platform has no analytics, returned nothing for this period, or the channel has to be reconnected.
If the channel is not found, or the platform refused to give the numbers, the result contains output.errors with the reason.
`,
      inputSchema: z.object({
        id: z.string().describe('The "id" of the channel (integration)'),
        days: z
          .number()
          .int()
          .min(1)
          .optional()
          .describe('How many days back to load, for example 7, 30 or 90. Defaults to 7'),
        paidConfirmed: z
          .boolean()
          .optional()
          .describe(
            'The user agreed to load the numbers of a platform that charges for reading them'
          ),
      }),
      outputSchema: z.object({
        output: z
          .object({
            analytics: z.array(
              z.object({
                label: z.string().describe('The metric name'),
                percentageChange: z.number(),
                total: z
                  .string()
                  .optional()
                  .describe('The metric value for the whole period'),
                ratio: z
                  .boolean()
                  .optional()
                  .describe('The values are 0-1 ratios (0.15 is 15%)'),
                notDaily: z
                  .boolean()
                  .optional()
                  .describe(
                    'The data points are not one per day (a start and an end value): use the total'
                  ),
                aggregation: z
                  .enum(['sum', 'average', 'latest'])
                  .optional()
                  .describe(
                    'How the data points make the period value: sum, average per day, or the latest point'
                  ),
                unit: z
                  .string()
                  .optional()
                  .describe('What the values are, for example seconds'),
                previous: z
                  .object({
                    total: z.string(),
                    from: z.string(),
                    to: z.string(),
                  })
                  .optional()
                  .describe(
                    'The same metric over the same number of days right before, from and to are its real first and last day, when the platform can load it'
                  ),
                average: z
                  .boolean()
                  .optional()
                  .describe(
                    'The metric is a rate or an average: average its data points instead of adding them up'
                  ),
                breakdowns: z
                  .array(
                    z.object({
                      label: z
                        .string()
                        .describe('What the metric is split by, for example Content type'),
                      values: z.array(
                        z.object({
                          label: z.string(),
                          total: z.string(),
                        })
                      ),
                    })
                  )
                  .optional()
                  .describe('The metric total split by a dimension'),
                data: z.array(
                  z.object({
                    total: z.string(),
                    date: z.string(),
                  })
                ),
              })
            ),
          })
          .or(z.object({ errors: z.string() })),
      }),
      toModelOutput: analyticsForAssistant,
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        const org = JSON.parse(
          (context?.requestContext as any)?.get('organization') as string
        );

        try {
          const channel = await this._integrationService.getIntegrationById(
            org.id,
            inputData.id
          );
          const provider =
            channel &&
            this._integrationManager.getSocialIntegration(
              channel.providerIdentifier
            );
          if (provider?.paidAnalytics && !inputData.paidConfirmed) {
            return {
              output: {
                errors: `${provider.name} charges for reading these numbers. Ask the user if they want to load them, then call again with paidConfirmed true.`,
              },
            };
          }

          const { analytics, problem } =
            await this._integrationService.loadAnalytics(
              org,
              inputData.id,
              String(inputData.days || 7)
            );

          if (problem) {
            return { output: { errors: analyticsProblemText(problem) } };
          }

          return {
            output: {
              analytics: (analytics || []).map((p) => ({
                label: p.label || '',
                percentageChange: p.percentageChange || 0,
                ...(p.total !== undefined ? { total: String(p.total) } : {}),
                ...(p.aggregation ? { aggregation: p.aggregation } : {}),
                ...(p.ratio ? { ratio: true } : {}),
                ...(p.unit ? { unit: p.unit } : {}),
                ...(p.notDaily ? { notDaily: true } : {}),
                ...(p.previous
                  ? {
                      previous: {
                        total: String(p.previous.total),
                        from: String(p.previous.from),
                        to: String(p.previous.to),
                      },
                    }
                  : {}),
                ...(p.average ? { average: true } : {}),
                ...(p.breakdowns?.length
                  ? {
                      breakdowns: p.breakdowns.map((b) => ({
                        label: String(b.label),
                        values: (b.values || []).map((v) => ({
                          label: String(v.label),
                          total: String(v.total ?? ''),
                        })),
                      })),
                    }
                  : {}),
                data: (p.data || []).map((d) => ({
                  total: String(d.total ?? ''),
                  date: String(d.date),
                })),
              })),
            },
          };
        } catch (err: any) {
          return { output: { errors: err?.message || 'Channel not found' } };
        }
      },
    });
  }
}
