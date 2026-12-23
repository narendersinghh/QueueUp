import { FC } from 'react';
import { H, P, UL } from '@gitroom/frontend/components/legal/legal.templates';
import {
  A,
  Block,
  Code,
  DocsServer,
  Note,
  OL,
  Table,
} from '@gitroom/frontend/components/legal/docs/docs.ui';

export const OAuthDocs: FC<{ server: DocsServer }> = ({ server }) => (
  <>
    <P>
      For developers. An OAuth app lets other people connect their own QueueUp account on this server to a product you
      build. They approve it on a QueueUp page, and you never see their API key. To automate your own account, use the{' '}
      <A href="/docs/api">API key</A> instead.
    </P>
    <H>1. Create the app</H>
    <P>
      An admin opens Settings → API &amp; developers → For developers and creates an OAuth app with a name and a redirect
      URL. Each team can have one app. Copy the client secret (<Code>pcs_…</Code>) right away: it is shown only once. The
      client ID (<Code>pca_…</Code>) stays visible.
    </P>
    <H>2. Send the person to the approval page</H>
    <Block>{`${server.appUrl}/oauth/authorize?client_id=YOUR_CLIENT_ID&response_type=code&state=RANDOM_TEXT`}</Block>
    <UL>
      <li>
        <Code>client_id</Code> and <Code>response_type=code</Code> are required.
      </li>
      <li>
        <Code>state</Code> is optional but recommended: it comes back unchanged, so you can check that the answer belongs
        to your request.
      </li>
      <li>The person always returns to the redirect URL saved in the app.</li>
    </UL>
    <H>3. Receive the code</H>
    <P>
      After approval the person returns to your redirect URL with <Code>?code=…&amp;state=…</Code>. If they decline, it
      is <Code>?error=access_denied</Code>. The code is valid for 10 minutes.
    </P>
    <H>4. Exchange the code for a token</H>
    <P>Do this on your server, never in the browser, because it uses the client secret.</P>
    <Block>{`curl -X POST "${server.backendUrl}/oauth/token" \\
  -H "Content-Type: application/json" \\
  -d '{
  "grant_type": "authorization_code",
  "code": "THE_CODE",
  "client_id": "YOUR_CLIENT_ID",
  "client_secret": "YOUR_CLIENT_SECRET"
}'`}</Block>
    <P>
      You can also send the client ID and secret as a Basic <Code>Authorization</Code> header. The answer:
    </P>
    <Table
      head={['Field', 'Meaning']}
      rows={[
        [<Code key="1">access_token</Code>, 'The token to use, it starts with pos_'],
        [<Code key="2">token_type</Code>, 'bearer'],
        [<Code key="3">id</Code>, 'ID of the team that was connected'],
        [<Code key="4">cus</Code>, 'Payment customer ID of the team, empty when there is none'],
        [<Code key="5">scope</Code>, 'The permissions that were given'],
        [<Code key="6">expires_in</Code>, 'Ten years. The token does not expire by itself'],
        [
          <Code key="7">refresh_token</Code>,
          'The same value as the access token, for programs that insist on one. Refreshing gives the same token back',
        ],
      ]}
    />
    <H>5. Use the token</H>
    <P>
      It works like an API key on every address of the <A href="/docs/api">API</A>, except those for the owner of the
      server.
    </P>
    <Block>{`curl "${server.apiUrl}/me" \\
  -H "Authorization: pos_YOUR_TOKEN"`}</Block>
    <Note>
      For the API, send the token without the word &quot;Bearer&quot;. For the MCP address{' '}
      <Code>{server.mcpBase}/mcp</Code>, send <Code>Bearer pos_YOUR_TOKEN</Code>.
    </Note>
    <H>When a connection ends</H>
    <OL>
      <li>The person removes your app in Settings → Apps → Approved Apps.</li>
      <li>You delete the app. This disconnects everyone.</li>
    </OL>
    <P>
      The API then answers with status 401. A new client secret does not disconnect anyone: it is only used to exchange
      codes.
    </P>
    <H>Errors of the token address</H>
    <Table
      head={['error', 'Meaning']}
      rows={[
        [<Code key="1">invalid_client</Code>, 'The client ID or the secret is wrong (401)'],
        [<Code key="2">invalid_grant</Code>, 'The code is wrong, already used or older than 10 minutes (400)'],
        [
          <Code key="3">unsupported_grant_type</Code>,
          'grant_type must be authorization_code or refresh_token (400)',
        ],
      ]}
    />
  </>
);
