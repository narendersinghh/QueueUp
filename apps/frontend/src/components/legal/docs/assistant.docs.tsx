import { FC } from 'react';
import { H, P, UL } from '@gitroom/frontend/components/legal/legal.templates';
import {
  A,
  Block,
  Code,
  DocsServer,
  H3,
  Note,
  OL,
} from '@gitroom/frontend/components/legal/docs/docs.ui';
import {
  anyAssistant,
  getAgentInstructions,
  getMcpConfig,
  getMcpOauthUrl,
  McpClient,
  mcpClients,
  mcpConnectorUrls,
  mcpSignInSupported,
  RemoteMcpClient,
  remoteMcpClients,
} from '@gitroom/frontend/components/public-api/mcp.clients';

const KEY = 'YOUR_API_KEY';

const popularClients: McpClient[] = ['Claude Code', 'Cursor', 'Codex', 'VS Code / Copilot'];
const otherClients = mcpClients.filter((client) => !popularClients.includes(client));

const Assistant: FC<{ client: RemoteMcpClient | McpClient; server: DocsServer }> = ({
  client,
  server,
}) => {
  const { config, steps } = getMcpConfig(client, 'apikey', server.mcpBase, KEY);
  return (
    <>
      <H3>{client}</H3>
      <OL>
        <li>
          Copy this and replace <Code>{KEY}</Code> with your API key.
        </li>
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </OL>
      <Block>{config}</Block>
    </>
  );
};

export const AssistantDocs: FC<{ server: DocsServer }> = ({ server }) => {
  const signIn = mcpSignInSupported(server.backendUrl);
  return (
    <>
      <P>
        After you connect an assistant, you can ask it things like &quot;Which channels do I have?&quot;, &quot;Schedule
        this for Monday at 9 on LinkedIn&quot; or &quot;How did last week&apos;s posts do?&quot;. There are two ways to
        connect. Both need an admin, because only admins see this section and the API key.
      </P>
      <Note>
        Easiest: an admin opens Settings → API &amp; developers → Connect an AI assistant. The same steps are there, with
        your key already filled in.
      </Note>

      <H>Way 1: your own link (recommended)</H>
      <P>
        The assistant talks straight to this server, and it gets every tool this server has. Get your key in Settings →
        API &amp; developers, then follow the steps of your assistant. The menus of the assistants change now and then, so
        a name may differ a little. Some assistants only allow custom connectors on a paid plan, or only for an admin of
        your company account.
      </P>
      {(Object.keys(remoteMcpClients) as RemoteMcpClient[])
        .filter((client) => client !== anyAssistant)
        .map((client) => (
          <Assistant key={client} client={client} server={server} />
        ))}
      <Note>
        The link contains your API key. Treat it like a password: whoever has the link can use QueueUp for your team.
      </Note>
      {popularClients.map((client) => (
        <Assistant key={client} client={client} server={server} />
      ))}
      <details className="mb-[16px]">
        <summary className="cursor-pointer font-[600]">
          More assistants ({otherClients.join(', ')})
        </summary>
        {otherClients.map((client) => (
          <Assistant key={client} client={client} server={server} />
        ))}
      </details>
      <H3>Any other assistant</H3>
      <P>
        It has to support MCP servers over HTTP. If it can send a header, use the address <Code>{server.mcpBase}/mcp</Code>{' '}
        with the header <Code>Authorization: Bearer {KEY}</Code>. If it only takes an address, use:
      </P>
      <Block>{`${server.mcpBase}/mcp/${KEY}`}</Block>
      <H3>Signing in instead of using the key</H3>
      {signIn ? (
        <P>
          Assistants that support sign-in (OAuth) can use the address below. They open a QueueUp page where you sign in and
          choose &quot;Authorize&quot;, and no key is copied. To disconnect one later, open Settings → Apps → Approved
          Apps.
        </P>
      ) : (
        <P>
          There is also an address with sign-in (OAuth) instead of a key. On this server it usually does not work, because
          the API shares one address with the app and assistants look for the sign-in details in another place. Use the key.
        </P>
      )}
      <Block>{getMcpOauthUrl(server.mcpBase)}</Block>

      <H>Way 2: the ready-made connector</H>
      <P>
        Claude, ChatGPT, Cursor and Grok list a connector named <strong>Postiz</strong> in their own directory. QueueUp is
        based on the Postiz software, and that connector also works with this server:
      </P>
      <OL>
        <li>
          Open the connector and add it:{' '}
          {Object.entries(mcpConnectorUrls).map(([client, url], i) => (
            <span key={client}>
              {i > 0 && ', '}
              <A href={url}>{client}</A>
            </span>
          ))}
          .
        </li>
        <li>
          On the Postiz sign-in page that opens, do not sign in: choose <strong>Use self-hosted</strong>.
        </li>
        <li>
          Enter the address of this server as the <strong>Instance URL</strong> (below).
        </li>
        <li>
          Enter your <strong>API key</strong> from Settings → API &amp; developers and choose <strong>Connect</strong>.
          ChatGPT may ask for your email address too.
        </li>
      </OL>
      <Block>{server.mcpBase}</Block>
      <P>What you should know before you choose it:</P>
      <UL>
        <li>
          Everything the assistant does passes through the servers of Postiz, and your API key is stored there (encrypted). With your
          own link this is not the case.
        </li>
        <li>
          It only knows the tools Postiz has. Tools that exist only in QueueUp are missing, for example asking your
          designers for a creative (<Code>creativeTeamTool</Code>, <Code>creativeRequestTool</Code>).
        </li>
        <li>This server has to be reachable from the internet over https.</li>
      </UL>

      <H>Assistants without connectors</H>
      <P>
        For a plain chat window or an assistant in a terminal that can open web addresses, paste these instructions into the
        chat. It reads the <A href="/docs/api">API page</A> and asks you for your key.
      </P>
      <Block>{getAgentInstructions(server.appUrl, server.backendUrl)}</Block>

      <H>If it does not work</H>
      <UL>
        <li>
          &quot;Invalid API Key&quot;: copy the key again. It changes when an admin replaces it, and then every assistant
          needs the new one.
        </li>
        <li>Nothing happens: remove the connector from the assistant, add it again and start a new chat.</li>
        <li>It cannot reach the server: online assistants need an https address that is open to the internet.</li>
      </UL>
    </>
  );
};
