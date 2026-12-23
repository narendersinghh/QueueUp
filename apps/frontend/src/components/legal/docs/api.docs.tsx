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
import {
  API_GROUPS,
  ApiEndpoint,
  ApiField,
} from '@gitroom/frontend/components/legal/docs/api.endpoints';

const anchor = (title: string) =>
  title.toLowerCase().replace(/[^a-z0-9]+/g, '-');

// a value in single quotes for the shell
const quote = (text: string) => `'${text.replace(/'/g, `'\\''`)}'`;

const curl = (endpoint: ApiEndpoint, apiUrl: string) => {
  const path = endpoint.path.replace(/:(\w+)/g, (_, name) =>
    name === 'integration' && endpoint.path.startsWith('/social')
      ? 'linkedin'
      : name === 'id' || name === 'integration'
      ? 'ID'
      : name.replace(/([A-Z])/g, '_$1').toUpperCase()
  );
  const url = `${apiUrl}${path}${
    endpoint.exampleQuery ? `?${endpoint.exampleQuery}` : ''
  }`;
  return [
    `curl ${endpoint.method === 'GET' ? '' : `-X ${endpoint.method} `}"${url}"`,
    '  -H "Authorization: YOUR_API_KEY"',
    ...(endpoint.exampleBody
      ? [
          '  -H "Content-Type: application/json"',
          `  -d ${quote(JSON.stringify(endpoint.exampleBody, null, 2))}`,
        ]
      : []),
    ...(endpoint.exampleForm || []).map((field) => `  -F "${field}"`),
  ].join(' \\\n');
};

const Fields: FC<{ title: string; fields?: ApiField[] }> = ({
  title,
  fields,
}) =>
  !fields?.length ? null : (
    <Table
      head={[title, 'Needed', 'Meaning']}
      rows={fields.map((field) => [
        <Code key="name">{field.name}</Code>,
        field.required ? 'Yes' : 'No',
        field.text,
      ])}
    />
  );

const Endpoint: FC<{ endpoint: ApiEndpoint; apiUrl: string }> = ({
  endpoint,
  apiUrl,
}) => (
  <section id={anchor(endpoint.title)} className="pt-[20px] scroll-mt-[16px]">
    <h3 className="font-heading text-[16px] font-[700]">{endpoint.title}</h3>
    <div className="my-[6px] flex flex-wrap items-center gap-[8px]">
      <span className="rounded-[6px] bg-boxFocused text-textItemFocused text-[12px] font-[600] px-[8px] py-[2px]">
        {endpoint.method}
      </span>
      <Code>{endpoint.path}</Code>
    </div>
    <P>{endpoint.text}</P>
    <Fields title="In the address" fields={endpoint.params} />
    <Fields title="After the ?" fields={endpoint.query} />
    <Fields title="In the body" fields={endpoint.body} />
    <Block>{curl(endpoint, apiUrl)}</Block>
    <P>
      <strong>Answer:</strong> {endpoint.returns}
    </P>
  </section>
);

export const ApiDocs: FC<{ server: DocsServer }> = ({ server }) => (
  <>
    <P>
      The API lets a program do what you do in QueueUp: read channels, create posts, upload media and read statistics. If
      you do not write programs, read <A href="/docs/ai-assistants">Connect an AI assistant</A> or{' '}
      <A href="/docs/automations">Automations</A> instead.
    </P>
    <H>The basics</H>
    <P>Every address below starts with:</P>
    <Block>{server.apiUrl}</Block>
    <UL>
      <li>
        Send your API key with every request, in the header <Code>Authorization</Code>. Send only the key,{' '}
        <strong>without</strong> the word &quot;Bearer&quot;.
      </li>
      <li>
        Send data as JSON with the header <Code>Content-Type: application/json</Code>. Only the file upload uses a form.
      </li>
      <li>All dates are in UTC.</li>
      <li>Call the API from a server or a script. Browsers on other websites are blocked, and would show your key.</li>
    </UL>
    <H>Get a key</H>
    <OL>
      <li>Sign in as an admin of your team.</li>
      <li>Open Settings → API &amp; developers.</li>
      <li>In the card &quot;API key&quot;, choose Copy.</li>
    </OL>
    <P>
      There is one key per team, and it gives full access to its channels and posts. &quot;Replace key&quot; makes a new one
      and stops the old one at once. A token of an <A href="/docs/oauth">OAuth app</A> (<Code>pos_…</Code>) works in the same
      header.
    </P>
    <H>Limit</H>
    <P>
      Only <Code>POST /posts</Code> is limited: {server.postsPerHour} requests per hour for each team. One request can
      contain posts for several channels. After that the API answers with status 429 until the hour is over.
    </P>
    <H>Errors</H>
    <P>
      The status tells you what is wrong. The body has the reason in <Code>msg</Code> or <Code>message</Code>, which can be
      a text or a list of texts.
    </P>
    <Table
      head={['Status', 'Meaning']}
      rows={[
        [
          '400',
          <span key="400">
            Something in the request is wrong or missing. When a post breaks a rule of a platform, the body is{' '}
            <Code>{'{ "statusCode", "provider", "name", "message" }'}</Code>
          </span>,
        ],
        ['401', 'The key is missing or wrong, or the channel has to be reconnected'],
        ['402', 'The plan of the team does not allow it (only on servers with billing)'],
        ['403', 'Only for the owner of the server'],
        ['404', 'The post, channel or file does not exist. Some addresses answer 400 or 500 instead'],
        ['429', 'Too many requests, try again later'],
        ['500', 'Something failed on the server or the platform'],
      ]}
    />
    <Note>
      A post is checked when you create it, but it is published later. To know how it went, look at its{' '}
      <Code>state</Code> in <A href="#list-posts">List posts</A> or use a <A href="/docs/webhooks">webhook</A>.
    </Note>
    <H>All addresses</H>
    <UL>
      {API_GROUPS.map((group) => (
        <li key={group.title}>
          <A href={`#${anchor(group.title)}`}>{group.title}</A>:{' '}
          {group.endpoints.map((endpoint, i) => (
            <span key={endpoint.title}>
              {i > 0 && ', '}
              <A href={`#${anchor(endpoint.title)}`}>{endpoint.title}</A>
            </span>
          ))}
        </li>
      ))}
    </UL>
    {API_GROUPS.map((group) => (
      <div key={group.title} id={anchor(group.title)} className="scroll-mt-[16px]">
        <H>{group.title}</H>
        {!!group.text && <P>{group.text}</P>}
        {group.endpoints.map((endpoint) => (
          <Endpoint key={endpoint.title} endpoint={endpoint} apiUrl={server.apiUrl} />
        ))}
      </div>
    ))}
  </>
);
