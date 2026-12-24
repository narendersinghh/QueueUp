import type { ToolAction } from '@mastra/core/tools';

export type ToolReturn = ToolAction<any, any, any, any, any, any>;

// What the in-app agent only sometimes does
export type AgentJob =
  | 'schedule'
  | 'posts'
  | 'analytics'
  | 'channels'
  | 'requests'
  | 'canva'
  | 'video';

export interface AgentToolInterface {
  name: string;
  // the in-app agent gets the tool when it starts this job, and not with every
  // message: every tool it has costs tokens. Without it, it always has it
  job?: AgentJob;
  // needs an MCP host (e.g. renders a ui:// widget), so the in-app agent doesn't get it
  mcpOnly?: boolean;
  // graphic designers and content creators have it too, or only they have it.
  // Without it they never get the tool
  creative?: 'also' | 'only';
  // a tool of a feature this install has not configured is left out everywhere
  available?(): boolean;
  // works in an account that everyone connects themselves (such as canva):
  // only there for a user who did, so never over MCP
  connection?: string;
  // a self-hosted instance without it can still connect through the cloud
  // relay, calling it there asks to update the instance
  optionalOnSelfHosted?: boolean;
  run(): ToolReturn;
}
