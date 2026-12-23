import { FC } from 'react';
import { H, P, UL } from '@gitroom/frontend/components/legal/legal.templates';
import {
  Block,
  Code,
  OL,
  Table,
} from '@gitroom/frontend/components/legal/docs/docs.ui';

const EXAMPLE = [
  {
    id: 'cm6tcts4f0005qcwit25cis26',
    content: '<p>Our new menu is here</p>',
    publishDate: '2027-01-15T09:00:00.000Z',
    releaseURL: 'https://www.facebook.com/123/posts/456',
    state: 'PUBLISHED',
    integration: {
      id: 'cm6s4uyou0001i2r47pxix6z1',
      name: 'My Page',
      providerIdentifier: 'facebook',
      picture: 'https://example.com/picture.jpg',
      type: 'social',
    },
  },
];

export const WebhooksDocs: FC = () => (
  <>
    <P>
      A webhook is a message QueueUp sends to a web address you choose, each time a post is published. Use it to start an
      automation, fill in a sheet or tell your team in a chat.
    </P>
    <H>Add one</H>
    <OL>
      <li>
        In the other tool, create an address that receives webhooks and copy it. In n8n this is the Webhook node (method{' '}
        <Code>POST</Code>), in Make &quot;Custom webhook&quot;, in Zapier &quot;Catch Hook&quot;.
      </li>
      <li>In QueueUp, open Settings → Webhooks and choose &quot;Add a webhook&quot;.</li>
      <li>Give it a name and paste the address. It must start with https:// and be reachable from the internet.</li>
      <li>Choose all channels or only some of them.</li>
      <li>Choose &quot;Send Test&quot; to send an example, then save.</li>
    </OL>
    <H>What is sent</H>
    <P>
      A <Code>POST</Code> request with a JSON body. The body is a list with the published post. A post that goes to three
      channels sends three messages, one for each channel. The test sends a list with two example posts.
    </P>
    <Block>{JSON.stringify(EXAMPLE, null, 2)}</Block>
    <Table
      head={['Field', 'Meaning']}
      rows={[
        [<Code key="1">id</Code>, 'ID of the post in QueueUp'],
        [<Code key="2">content</Code>, 'The text, as HTML'],
        [<Code key="3">publishDate</Code>, 'The planned time, in UTC'],
        [<Code key="4">releaseURL</Code>, 'Link to the live post. Can be empty when the platform gives none'],
        [<Code key="5">state</Code>, <Code key="5b">PUBLISHED</Code>],
        [<Code key="6">integration</Code>, 'The channel: its ID, name, platform, picture and type'],
      ]}
    />
    <H>Good to know</H>
    <UL>
      <li>Webhooks are sent for published posts only, not for drafts, scheduled posts or posts that failed.</li>
      <li>
        Each message is sent once. If your address is offline or answers with an error, QueueUp does not send it again and
        does not show an error.
      </li>
      <li>
        Messages are not signed. Use an address that is hard to guess, and do not treat a message as proof of who sent it.
      </li>
      <li>Addresses in a private network are refused.</li>
    </UL>
  </>
);
