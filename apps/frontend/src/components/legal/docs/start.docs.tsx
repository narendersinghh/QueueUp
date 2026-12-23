import { FC } from 'react';
import {
  H,
  LegalCustomText,
  P,
  UL,
} from '@gitroom/frontend/components/legal/legal.templates';
import { A, DocsServer, Table } from '@gitroom/frontend/components/legal/docs/docs.ui';

export const StartDocs: FC<{ server: DocsServer; notes?: string }> = ({
  server,
  notes,
}) => (
  <>
    {!!notes && (
      <section className="mb-[24px] pb-[12px] border-b border-newBorder">
        <LegalCustomText text={notes} />
      </section>
    )}
    <P>
      QueueUp plans and publishes social media posts. You can do everything in the app at{' '}
      <A href={server.appUrl}>{server.appUrl}</A>. These pages are only for connecting QueueUp to{' '}
      <strong>other tools</strong>. Most people never need them.
    </P>
    <H>Which one do I need?</H>
    <Table
      head={['I want to…', 'Read']}
      rows={[
        [
          'Ask Claude, ChatGPT or another assistant to write and schedule posts',
          <A key="1" href="/docs/ai-assistants">Connect an AI assistant</A>,
        ],
        [
          'Create posts automatically, for example from a spreadsheet, with n8n, Make or Zapier',
          <A key="2" href="/docs/automations">Automations</A>,
        ],
        [
          'Get a message in another tool each time a post is published',
          <A key="3" href="/docs/webhooks">Webhooks</A>,
        ],
        [
          'Let my own program or website talk to QueueUp',
          <A key="4" href="/docs/api">API</A>,
        ],
        [
          'Build a product that other QueueUp users connect their account to',
          <A key="5" href="/docs/oauth">OAuth apps</A>,
        ],
      ]}
    />
    <H>The words, in plain English</H>
    <UL>
      <li>
        <strong>API key</strong>: a password for other programs. A tool that has it can act in QueueUp for your whole
        team. An admin finds it in Settings → API &amp; developers. Never post it in public or send it to someone you do
        not trust.
      </li>
      <li>
        <strong>API</strong>: the addresses programs use to talk to QueueUp, instead of clicking in the app.
      </li>
      <li>
        <strong>Connector</strong> (also called MCP server): the way an AI assistant uses QueueUp. You add it once in the
        settings of the assistant.
      </li>
      <li>
        <strong>Webhook</strong>: a message QueueUp sends to an address you choose when something happened.
      </li>
      <li>
        <strong>OAuth app</strong>: a &quot;Sign in with QueueUp&quot; for a product somebody builds. Only developers need
        it.
      </li>
      <li>
        <strong>Channel</strong>: one connected social account. The API calls it an <em>integration</em>.
      </li>
    </UL>
    <H>If a key was seen by someone else</H>
    <P>
      An admin opens Settings → API &amp; developers and chooses &quot;Replace key&quot;. The old key stops working at
      once, so every assistant, automation and program that uses it needs the new one.
    </P>
  </>
);
