// The assistants QueueUp can be connected to and what each one needs. Shared by
// Settings > API & developers and the onboarding.

export const anyAssistant = 'Any other assistant';

// These take one address to paste and can't send a header, so the API key
// travels inside the address
export const remoteMcpClients = {
  Claude: [
    'In Claude, open Settings (or Customize) > Connectors and choose "Add custom connector".',
    'Type QueueUp as the name, paste the link as the address and choose "Add".',
  ],
  ChatGPT: [
    'In ChatGPT, open Settings > Apps (called Connectors in some versions). In the advanced settings, turn on Developer mode.',
    'Choose "Create", type QueueUp as the name and paste the link as the server address. If it asks about authentication, choose none for a link that contains your key, or OAuth when you sign in.',
  ],
  [anyAssistant]: [
    'Look in its settings for "MCP server", "connector" or "integration".',
    'Add a new one, type QueueUp as the name and paste the link as the address. If it asks for a type, choose HTTP.',
  ],
} as const;

// The ready-made connector in the assistants' own directories. Postiz publishes
// it, and it reaches this server through "Use self-hosted" on its sign-in page.
export const mcpConnectorUrls = {
  Claude: 'https://claude.ai/directory/postiz',
  ChatGPT:
    'https://chatgpt.com/plugins/plugin_asdk_app_6aaaf1a529808191a2a15fde824bb013',
  Cursor: 'https://cursor.com/marketplace/postiz',
  'Grok Bot': 'https://x.ai/bot/plugin/58737848',
} as const;

// No connector settings: these get written instructions and use the API
export const chatOnlyMcpClients = ['Grok Bot', 'Only a chat window'] as const;

export const mcpClients = [
  'OpenClaw',
  'Hermes',
  'NanoClaw',
  'Claude Code',
  'Cursor',
  'Codex',
  'VS Code / Copilot',
  'Windsurf',
  'Amp',
  'Gemini CLI',
  'Warp',
] as const;

export type RemoteMcpClient = keyof typeof remoteMcpClients;
export type ChatOnlyMcpClient = (typeof chatOnlyMcpClients)[number];
export type McpClient = (typeof mcpClients)[number];
export type AnyMcpClient = RemoteMcpClient | ChatOnlyMcpClient | McpClient;

// oauth: no API key, the client registers itself (DCR) and the user signs in to QueueUp
// apikey: the organization API key, as a Bearer header (or inside the URL for remote clients)
export type McpAuth = 'oauth' | 'apikey';

export const getMcpOauthUrl = (mcpBase: string) =>
  `${mcpBase}/mcp-oauth-dynamic`;

// Assistants look for the sign-in details at the root of the backend's domain
// (/.well-known, see start.mcp.ts). A backend served under a path (/api, the
// docker image) doesn't answer there, so the API key is the default for it.
export const mcpSignInSupported = (backendUrl: string) => {
  try {
    return new URL(backendUrl).pathname === '/';
  } catch {
    return false;
  }
};

export const isRemoteMcpClient = (client: string): client is RemoteMcpClient =>
  client in remoteMcpClients;

export const isChatOnlyMcpClient = (
  client: string
): client is ChatOnlyMcpClient =>
  (chatOnlyMcpClients as readonly string[]).includes(client);

export const getAgentInstructions = (frontEndUrl: string, backendUrl: string) =>
  `Use the API of my QueueUp server to schedule my social media posts. First read its documentation: ${frontEndUrl}/docs/api - the address of the API is ${backendUrl}/public/v1. Ask me for my API key, send it in the Authorization header of every request exactly as I give it (without "Bearer") and never show it in your answers. Before you schedule, change or delete anything, tell me what you are going to do and wait for my OK.`;

export const getMcpConfig = (
  client: RemoteMcpClient | McpClient,
  auth: McpAuth,
  mcpBase: string,
  apiKey: string
): { config: string; steps: readonly string[] } => {
  if (isRemoteMcpClient(client)) {
    return {
      config:
        auth === 'oauth' ? getMcpOauthUrl(mcpBase) : `${mcpBase}/mcp/${apiKey}`,
      steps: remoteMcpClients[client],
    };
  }

  const oauthUrl = getMcpOauthUrl(mcpBase);
  const urlBase = `${mcpBase}/mcp`;
  const bearer = `Bearer ${apiKey}`;

  const json = (obj: object) => JSON.stringify(obj, null, 2);

  if (auth === 'oauth') {
    switch (client) {
      case 'Claude Code':
        return {
          config: `claude mcp add queueup --transport http "${oauthUrl}"`,
          steps: ['Run this command in your terminal.'],
        };
      case 'Cursor':
        return {
          config: json({ mcpServers: { queueup: { url: oauthUrl } } }),
          steps: ['Add this to .cursor/mcp.json in your project root.'],
        };
      case 'VS Code / Copilot':
        return {
          config: json({
            servers: { queueup: { type: 'http', url: oauthUrl } },
          }),
          steps: ['Add this to .vscode/mcp.json in your project root.'],
        };
      case 'Windsurf':
        return {
          config: json({
            mcpServers: { queueup: { serverUrl: oauthUrl } },
          }),
          steps: ['Add this to ~/.codeium/windsurf/mcp_config.json'],
        };
      case 'Amp':
        return {
          config: `amp mcp add queueup ${oauthUrl}`,
          steps: ['Run this command in your terminal.'],
        };
      case 'Codex':
        return {
          config: `# ~/.codex/config.toml\n\n[mcp_servers.queueup]\nurl = "${oauthUrl}"`,
          steps: ['Add this to ~/.codex/config.toml, then run: codex mcp login queueup'],
        };
      case 'Gemini CLI':
        return {
          config: json({ mcpServers: { queueup: { url: oauthUrl } } }),
          steps: ['Add this to ~/.gemini/settings.json'],
        };
      case 'Warp':
        return {
          config: json({ queueup: { url: oauthUrl } }),
          steps: ['Open Settings > MCP Servers > + Add, then paste this config.'],
        };
      case 'Hermes':
        return {
          config: `# ~/.hermes/config.yaml\n\nmcp_servers:\n  queueup:\n    url: "${oauthUrl}"\n    auth: oauth`,
          steps: ['Add this to ~/.hermes/config.yaml, then run /reload-mcp in the chat.'],
        };
      case 'OpenClaw':
        return {
          config: `openclaw mcp add queueup --url ${oauthUrl} --transport streamable-http --auth oauth && openclaw mcp login queueup`,
          steps: ['Run this command in your terminal.'],
        };
      case 'NanoClaw':
        return {
          config: `ncl groups config add-mcp-server --id <group-id> --name queueup --url ${oauthUrl}`,
          steps: ['Run this in your terminal, replace <group-id> with the agent group that should get QueueUp.'],
        };
    }
  }

  switch (client) {
    case 'Claude Code':
      return {
        config: `claude mcp add --transport http queueup ${urlBase} --header "Authorization: ${bearer}"`,
        steps: ['Run this command in your terminal.'],
      };
    case 'Cursor':
      return {
        config: json({
          mcpServers: {
            queueup: { url: urlBase, headers: { Authorization: bearer } },
          },
        }),
        steps: ['Add this to .cursor/mcp.json in your project root.'],
      };
    case 'VS Code / Copilot':
      return {
        config: json({
          servers: {
            queueup: {
              type: 'http',
              url: urlBase,
              headers: { Authorization: bearer },
            },
          },
        }),
        steps: ['Add this to .vscode/mcp.json in your project root.'],
      };
    case 'Windsurf':
      return {
        config: json({
          mcpServers: {
            queueup: {
              serverUrl: urlBase,
              headers: { Authorization: bearer },
            },
          },
        }),
        steps: ['Add this to ~/.codeium/windsurf/mcp_config.json'],
      };
    case 'Amp':
      return {
        config: json({
          'amp.mcpServers': {
            queueup: { url: urlBase, headers: { Authorization: bearer } },
          },
        }),
        steps: ['Add this to your Amp settings.json'],
      };
    case 'Codex':
      return {
        config: `# ~/.codex/config.toml\n\n[mcp_servers.queueup]\nurl = "${urlBase}"\nhttp_headers = { "Authorization" = "${bearer}" }`,
        steps: ['Add this to ~/.codex/config.toml'],
      };
    case 'Gemini CLI':
      return {
        config: json({
          mcpServers: {
            queueup: { url: urlBase, headers: { Authorization: bearer } },
          },
        }),
        steps: ['Add this to ~/.gemini/settings.json'],
      };
    case 'Warp':
      return {
        config: json({
          queueup: { url: urlBase, headers: { Authorization: bearer } },
        }),
        steps: ['Open Settings > MCP Servers > + Add, then paste this config.'],
      };
    case 'Hermes':
      return {
        config: `# ~/.hermes/config.yaml\n\nmcp_servers:\n  queueup:\n    url: "${urlBase}"\n    headers:\n      Authorization: "${bearer}"`,
        steps: ['Add this to ~/.hermes/config.yaml, then run /reload-mcp in the chat.'],
      };
    case 'OpenClaw':
      return {
        config: json({
          mcp: {
            servers: {
              queueup: {
                url: urlBase,
                transport: 'streamable-http',
                headers: { Authorization: bearer },
              },
            },
          },
        }),
        steps: ['Add this to ~/.openclaw/openclaw.json'],
      };
    case 'NanoClaw':
      // No headers flag, the key travels inside the URL like remote clients
      return {
        config: `ncl groups config add-mcp-server --id <group-id> --name queueup --url ${mcpBase}/mcp/${apiKey}`,
        steps: ['Run this in your terminal, replace <group-id> with the agent group that should get QueueUp.'],
      };
  }
};
