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
import { EXAMPLE_POST } from '@gitroom/frontend/components/legal/docs/api.endpoints';

export const AutomationsDocs: FC<{ server: DocsServer }> = ({ server }) => (
  <>
    <P>
      n8n, Make and Zapier can all send a web request, and that is all QueueUp needs. You need an API key: an admin copies
      it in Settings → API &amp; developers.
    </P>
    <H>The request that creates a post</H>
    <Table
      head={['Field', 'Value']}
      rows={[
        ['Method', <Code key="1">POST</Code>],
        ['URL', <Code key="2">{server.apiUrl}/posts</Code>],
        [
          'Header',
          <span key="3">
            Name <Code>Authorization</Code>, value: your API key and nothing else (no &quot;Bearer&quot;)
          </span>,
        ],
        [
          'Body type',
          <span key="4">
            JSON (<Code>application/json</Code>)
          </span>,
        ],
        ['Body', 'The example below'],
      ]}
    />
    <Block>{JSON.stringify(EXAMPLE_POST, null, 2)}</Block>
    <UL>
      <li>
        Replace <Code>CHANNEL_ID</Code> with the ID of your channel. To see all IDs, send a <Code>GET</Code> request with
        the same header to <Code>{server.apiUrl}/integrations</Code>.
      </li>
      <li>
        <Code>date</Code> is in UTC. To save a draft instead, change <Code>schedule</Code> to <Code>draft</Code>.
      </li>
      <li>
        Some channels need their own <Code>settings</Code>, for example a board on Pinterest. See{' '}
        <A href="/docs/api#create-a-post">Create a post</A>.
      </li>
      <li>
        For a picture, first upload it with <Code>POST {server.apiUrl}/upload-from-url</Code> and put the{' '}
        <Code>id</Code> and <Code>path</Code> of the answer in <Code>image</Code>.
      </li>
    </UL>
    <Note>
      Try it with <Code>&quot;type&quot;: &quot;draft&quot;</Code> first. The post appears in your calendar and nothing is
      published.
    </Note>
    <H>n8n</H>
    <OL>
      <li>
        Add the built-in <strong>HTTP Request</strong> node after your trigger.
      </li>
      <li>
        Set Method to <Code>POST</Code> and paste the URL from the table.
      </li>
      <li>
        Under Authentication choose Generic Credential Type → Header Auth, and create a credential with the name{' '}
        <Code>Authorization</Code> and your API key as the value. This keeps the key out of the workflow.
      </li>
      <li>
        Turn on Send Body, choose JSON, and paste the example. Replace the texts with values from earlier nodes.
      </li>
    </OL>
    <P>
      There is also a community node, the package <Code>n8n-nodes-postiz</Code>. In its credential, enter{' '}
      <Code>{server.backendUrl}</Code> as the host and your API key.
    </P>
    <H>Make</H>
    <OL>
      <li>
        Add the <strong>HTTP</strong> app and choose the module that makes a request.
      </li>
      <li>Fill in the URL, the method and the header from the table.</li>
      <li>Choose a raw JSON body and paste the example.</li>
    </OL>
    <H>Zapier</H>
    <OL>
      <li>
        Add <strong>Webhooks by Zapier</strong> as the action and choose <strong>Custom Request</strong>. Zapier may ask
        for a paid plan for it.
      </li>
      <li>Fill in the method, the URL and the header from the table, and paste the example as the data.</li>
    </OL>
    <H>The other direction</H>
    <P>
      To start an automation when a post is published, use a <A href="/docs/webhooks">webhook</A>.
    </P>
    <H>Limits</H>
    <P>
      Your team can send up to {server.postsPerHour} create-post requests per hour. One request can contain posts for
      several channels. Other requests are not counted.
    </P>
  </>
);
