// The public API as documented on /docs/api. It describes
// public.integrations.controller.ts and its DTOs: change both together.

export interface ApiField {
  name: string;
  required?: boolean;
  text: string;
}

export interface ApiEndpoint {
  title: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  text: string;
  // values inside the address, only named in the path when they explain themselves
  params?: ApiField[];
  query?: ApiField[];
  exampleQuery?: string;
  body?: ApiField[];
  exampleBody?: object;
  // sent as a form with a file instead of JSON
  exampleForm?: string[];
  returns: string;
}

export const EXAMPLE_POST = {
  type: 'schedule',
  date: '2027-01-15T09:00:00.000Z',
  shortLink: false,
  tags: [] as object[],
  posts: [
    {
      integration: { id: 'CHANNEL_ID' },
      value: [{ content: '<p>Hello from the API</p>', image: [] as object[] }],
      settings: {},
    },
  ],
};

const channelId: ApiField = {
  name: 'id',
  required: true,
  text: 'ID of the channel, from "List channels"',
};
const postId: ApiField = {
  name: 'id',
  required: true,
  text: 'ID of the post',
};

export const API_GROUPS: {
  title: string;
  text?: string;
  endpoints: ApiEndpoint[];
}[] = [
  {
    title: 'Account and channels',
    endpoints: [
      {
        title: 'Check the key',
        method: 'GET',
        path: '/is-connected',
        text: 'The easiest way to test your key.',
        returns: '{ "connected": true }',
      },
      {
        title: 'Who am I',
        method: 'GET',
        path: '/me',
        text: 'The team the key belongs to. "user" is only filled in for tokens of an OAuth app, an API key belongs to the whole team.',
        returns:
          '{ "organization": { "id", "name" }, "user": { "id", "name", "picture" } or null }',
      },
      {
        title: 'List channels',
        method: 'GET',
        path: '/integrations',
        text: 'All connected channels. You need the "id" of a channel to post to it.',
        query: [
          { name: 'group', text: 'Only the channels of this client (group) ID' },
        ],
        returns:
          'A list of { "id", "name", "identifier", "picture", "disabled", "profile", "customer" }. "identifier" is the platform, "customer" is the client with "id" and "name".',
      },
      {
        title: 'List clients',
        method: 'GET',
        path: '/groups',
        text: 'The clients (groups) channels are sorted into.',
        returns: 'A list of { "id", "name" }',
      },
      {
        title: 'Rules and settings of a channel',
        method: 'GET',
        path: '/integration-settings/:id',
        text: 'What a post on this channel may contain: its rules, the maximum length, the fields of "settings" and the tools for "Look something up on the platform". Read it before you post to a platform for the first time.',
        params: [channelId],
        returns:
          '{ "output": { "rules", "maxLength", "settings", "tools" } }. "settings" is a JSON schema, or a sentence when there is nothing to set.',
      },
      {
        title: 'Look something up on the platform',
        method: 'POST',
        path: '/integration-trigger/:id',
        text: 'Runs one of the "tools" listed by the address above, for example to list the boards of a Pinterest account.',
        params: [channelId],
        body: [
          {
            name: 'methodName',
            required: true,
            text: 'The "methodName" of the tool',
          },
          { name: 'data', text: 'The values the tool asks for, as text' },
        ],
        exampleBody: { methodName: 'METHOD_NAME', data: {} },
        returns: '{ "output": … }, different for every tool',
      },
      {
        title: 'Link to connect a channel',
        method: 'POST',
        path: '/integrations/connect',
        text: 'Makes a link you can send to a client. They read what it does, sign in to the platform and the channel appears in QueueUp. They need no QueueUp account. The link works for one hour.',
        body: [
          {
            name: 'integration',
            required: true,
            text: 'The platform, for example facebook, instagram, linkedin-page or x',
          },
          {
            name: 'redirectUrl',
            text: 'Where the person goes afterwards, an http or https address',
          },
        ],
        exampleBody: { integration: 'facebook' },
        returns: '{ "url" }',
      },
      {
        title: 'Direct sign-in address of a platform',
        method: 'GET',
        path: '/social/:integration',
        text: 'Like the link above, but the address opens the sign-in page of the platform at once. It works for one hour. It is only for platforms with a sign-in page: those that need a server address are refused, and those that ask for a password or key (such as Bluesky, WordPress or Medium) return no usable address.',
        params: [
          {
            name: 'integration',
            required: true,
            text: 'The platform, for example linkedin',
          },
        ],
        query: [
          {
            name: 'refresh',
            text: 'ID of an existing channel, to reconnect it instead of adding a new one',
          },
        ],
        returns: '{ "url" }',
      },
      {
        title: 'Delete a channel',
        method: 'DELETE',
        path: '/integrations/:id',
        text: 'Removes the channel from QueueUp together with its posts in QueueUp. Posts that are already live stay on the platform.',
        params: [channelId],
        returns: '{ "id" }',
      },
    ],
  },
  {
    title: 'Posts',
    endpoints: [
      {
        title: 'Create a post',
        method: 'POST',
        path: '/posts',
        text: 'Creates one post for each channel in "posts". This is the only address with a limit per hour.',
        body: [
          {
            name: 'type',
            required: true,
            text: 'schedule (publish at "date"), now (publish at once) or draft (only save). update changes existing posts, whose IDs you give in value[].id, and keeps their state',
          },
          {
            name: 'date',
            required: true,
            text: 'Date and time in UTC, like 2027-01-15T09:00:00.000Z. Also needed for now and draft',
          },
          {
            name: 'shortLink',
            required: true,
            text: 'true shortens the links in the text, false leaves them',
          },
          {
            name: 'tags',
            required: true,
            text: 'Labels in the calendar: a list of { "value", "label" } with the name of the tag in both. The tag must exist in QueueUp, an unknown one is ignored. Can be empty: []',
          },
          { name: 'inter', text: 'Repeat the post every this many days' },
          { name: 'posts', required: true, text: 'A list with one entry per channel' },
          {
            name: 'posts[].integration.id',
            required: true,
            text: 'ID of the channel',
          },
          {
            name: 'posts[].value',
            required: true,
            text: 'The post, and after it any comments or further posts of a thread',
          },
          {
            name: 'posts[].value[].content',
            required: true,
            text: 'The text as HTML, each paragraph in <p>. Allowed: p, br, strong, u, a, ul, li, h1, h2, h3, span, img. Can be empty ("") when there is media',
          },
          {
            name: 'posts[].value[].image',
            required: true,
            text: 'Images and videos: a list of { "id", "path" } from an upload, with optional "alt" and "thumbnail". Can be empty: []',
          },
          {
            name: 'posts[].value[].delay',
            text: 'Minutes to wait before this comment is published',
          },
          {
            name: 'posts[].settings',
            text: 'Settings of the platform, see "Rules and settings of a channel". X needs who_can_reply_post (for example everyone), Instagram needs post_type (post or story)',
          },
        ],
        exampleBody: EXAMPLE_POST,
        returns: 'A list of { "postId", "integration" }, one per channel',
      },
      {
        title: 'List posts',
        method: 'GET',
        path: '/posts',
        text: 'All posts planned or published between two dates. A repeating post appears once for each repetition, with the same ID.',
        query: [
          { name: 'startDate', required: true, text: 'Start, in UTC' },
          { name: 'endDate', required: true, text: 'End, in UTC' },
          { name: 'customer', text: 'Only the posts of this client (group) ID' },
        ],
        exampleQuery:
          'startDate=2027-01-01T00:00:00.000Z&endDate=2027-01-31T23:59:59.000Z',
        returns:
          '{ "posts": [ … ] }. Each has "id", "content", "publishDate", "state" (QUEUE, PUBLISHED, ERROR or DRAFT), "releaseURL" (link to the live post), "error", "group", "tags", "settings" and "integration".',
      },
      {
        title: 'Find a free time',
        method: 'GET',
        path: '/find-slot/:id',
        text: 'The next free posting time of a channel, from the times set for it in QueueUp.',
        params: [channelId],
        returns: '{ "date" }, in UTC',
      },
      {
        title: 'Change the settings of a post',
        method: 'PUT',
        path: '/posts/:id/settings',
        text: 'Only for drafts and posts that were not published yet. Changes the fields you send and keeps the others.',
        params: [postId],
        body: [
          {
            name: 'settings',
            required: true,
            text: 'The settings of the platform to change',
          },
        ],
        exampleBody: { settings: { who_can_reply_post: 'everyone' } },
        returns: '{ "postId", "publishDate" }',
      },
      {
        title: 'Change the media of a post',
        method: 'PUT',
        path: '/posts/:id/attachments',
        text: 'Only for drafts and posts that were not published yet. The list replaces all images and videos of the post, an empty list removes them.',
        params: [postId],
        body: [
          {
            name: 'attachments',
            required: true,
            text: 'A list of { "id", "path" } from an upload, with optional "alt" and "thumbnail"',
          },
        ],
        exampleBody: { attachments: [{ id: 'MEDIA_ID', path: 'MEDIA_PATH' }] },
        returns: '{ "postId", "publishDate" }',
      },
      {
        title: 'Switch between draft and scheduled',
        method: 'PUT',
        path: '/posts/:id/status',
        text: 'Do not use it on a post that is already published: schedule puts it in the queue again. A post whose time has passed can go out right away.',
        params: [postId],
        body: [{ name: 'status', required: true, text: 'draft or schedule' }],
        exampleBody: { status: 'schedule' },
        returns: '{ "id", "state" }',
      },
      {
        title: 'Delete a post',
        method: 'DELETE',
        path: '/posts/:id',
        text: 'Deletes the post with its comments, and all repetitions of a repeating post. A post that is already live stays on the platform.',
        params: [postId],
        returns: '{ "id" }',
      },
      {
        title: 'Delete a post by its group',
        method: 'DELETE',
        path: '/posts/group/:group',
        text: 'The same, with the "group" value from "List posts".',
        params: [{ name: 'group', required: true, text: 'Group of the post' }],
        returns: '{ "id" }, or { "error": true } when there is no such group',
      },
      {
        title: 'Find the live post on the platform',
        method: 'GET',
        path: '/posts/:id/missing',
        text: 'Some platforms do not say which live post belongs to yours, and its statistics then answer { "missing": true }. This lists the recent content of the channel, so you can pick the right one.',
        params: [postId],
        returns: 'A list of { "id", "url" }, empty when nothing is missing',
      },
      {
        title: 'Link the live post',
        method: 'PUT',
        path: '/posts/:id/release-id',
        text: 'Saves the ID you picked in the list above.',
        params: [postId],
        body: [
          { name: 'releaseId', required: true, text: 'The "id" from the list' },
        ],
        exampleBody: { releaseId: 'PLATFORM_POST_ID' },
        returns: 'The post',
      },
    ],
  },
  {
    title: 'Images and videos',
    text: 'Upload media first, then use the "id" and "path" of the answer in a post.',
    endpoints: [
      {
        title: 'Upload a file',
        method: 'POST',
        path: '/upload',
        text: 'Images up to 10 MB (JPG, PNG, GIF, WebP, AVIF, BMP, TIFF) and MP4 videos up to 1 GB, PDFs up to 100 MB. A server in front of QueueUp can have a lower limit. In a post use JPG, PNG, GIF, WebP or MP4, or one PDF on LinkedIn.',
        body: [
          { name: 'file', required: true, text: 'The file, sent as a form' },
          {
            name: 'adjust',
            text: 'true fits the file to the limits of the platforms, when this server supports it',
          },
        ],
        exampleForm: ['file=@photo.jpg'],
        returns:
          '{ "id", "name", "originalName", "path", "thumbnail", "alt", "status" }',
      },
      {
        title: 'Upload from an address',
        method: 'POST',
        path: '/upload-from-url',
        text: 'The same limits. The address must be public, start with https:// and end with .png, .jpg, .jpeg, .gif, .webp, .mp4 or .pdf.',
        body: [
          { name: 'url', required: true, text: 'Address of the file' },
          { name: 'adjust', text: 'true or false, see above' },
        ],
        exampleBody: { url: 'https://example.com/photo.jpg' },
        returns: 'The same as "Upload a file"',
      },
      {
        title: 'Status of a file',
        method: 'GET',
        path: '/media/:id/status',
        text: 'Only useful after an upload with adjust. Wait for ready before the post is published.',
        params: [{ name: 'id', required: true, text: 'ID of the file' }],
        returns:
          '{ "id", "path", "status" } with status processing, ready or failed, and sometimes "warning" or "error"',
      },
      {
        title: 'List the media library',
        method: 'GET',
        path: '/media',
        text: 'Newest first, 18 per page.',
        query: [
          { name: 'page', text: 'Page number, starts at 1' },
          { name: 'search', text: 'Part of the original file name' },
        ],
        returns:
          '{ "pages", "results": [ { "id", "name", "originalName", "path", "createdAt" } ] }',
      },
    ],
  },
  {
    title: 'Statistics and notifications',
    endpoints: [
      {
        title: 'Statistics of a channel',
        method: 'GET',
        path: '/analytics/:integration',
        text: 'Empty when the platform gives no statistics.',
        params: [{ ...channelId, name: 'integration' }],
        query: [{ name: 'date', text: 'Number of days back, 7 if you leave it out' }],
        exampleQuery: 'date=30',
        returns:
          'A list of { "label", "data": [ { "total", "date" } ], "percentageChange", "total" }. The labels differ per platform.',
      },
      {
        title: 'Statistics of a post',
        method: 'GET',
        path: '/analytics/post/:postId',
        text: 'For published posts.',
        params: [{ ...postId, name: 'postId' }],
        query: [{ name: 'date', required: true, text: 'Number of days back' }],
        exampleQuery: 'date=30',
        returns:
          'The same kind of list, or { "missing": true }, see "Find the live post on the platform"',
      },
      {
        title: 'Notifications',
        method: 'GET',
        path: '/notifications',
        text: 'Messages of the team, for example about published and failed posts. 100 per page.',
        query: [{ name: 'page', text: 'Page number, starts at 0' }],
        returns:
          '{ "notifications": [ { "id", "content", "link", "createdAt" } ], "total", "page", "limit", "hasMore" }',
      },
    ],
  },
  {
    title: 'Video tools',
    text: 'These only work when the person who runs this server has set up the services they need.',
    endpoints: [
      {
        title: 'Generate a video',
        method: 'POST',
        path: '/generate-video',
        text: 'Waits until the video is ready, which can take minutes, and saves it in the media library.',
        body: [
          {
            name: 'type',
            required: true,
            text: 'image-text-slides or seedance. A wrong type answers with the ones this server has',
          },
          { name: 'output', required: true, text: 'vertical or horizontal' },
          {
            name: 'customParams',
            required: true,
            text: 'image-text-slides: { "prompt", "voice" }. seedance: { "prompt", "images" } with up to 3 { "id", "path" }',
          },
        ],
        exampleBody: {
          type: 'image-text-slides',
          output: 'vertical',
          customParams: { prompt: 'Three tips for better coffee', voice: 'VOICE_ID' },
        },
        returns: 'The same as "Upload a file"',
      },
      {
        title: 'Voices for a video',
        method: 'POST',
        path: '/video/function',
        text: 'Lists the voices for image-text-slides.',
        body: [
          { name: 'identifier', required: true, text: 'image-text-slides' },
          { name: 'functionName', required: true, text: 'loadVoices' },
          { name: 'params', text: 'Not needed for loadVoices' },
        ],
        exampleBody: {
          identifier: 'image-text-slides',
          functionName: 'loadVoices',
        },
        returns: 'The voices with their IDs',
      },
      {
        title: 'Cut a YouTube video into clips',
        method: 'POST',
        path: '/clipping',
        text: 'Starts in the background and saves short vertical clips in the media library. One at a time.',
        body: [
          { name: 'url', required: true, text: 'Address of the YouTube video' },
          { name: 'clips', text: 'How many at most, 1 to 10 (5 if you leave it out)' },
          {
            name: 'fit',
            text: 'blur keeps the whole picture on a blurred background, crop fills the screen. blur if you leave it out',
          },
          {
            name: 'integrations',
            text: 'Up to 20 channel IDs to make draft posts for',
          },
        ],
        exampleBody: { url: 'https://www.youtube.com/watch?v=VIDEO_ID', clips: 3 },
        returns: '{ "id" }',
      },
      {
        title: 'List clippings',
        method: 'GET',
        path: '/clipping',
        text: 'Newest first, 20 per page.',
        query: [{ name: 'page', text: 'Page number, starts at 1' }],
        returns:
          '{ "pages", "results": [ { "id", "url", "status", "error", "title", "thumbnail", "duration", "createdAt" } ] }',
      },
      {
        title: 'One clipping with its clips',
        method: 'GET',
        path: '/clipping/:id',
        text: 'Ask again until "status" is completed or failed.',
        params: [{ name: 'id', required: true, text: 'ID of the clipping' }],
        returns:
          'The clipping with "clips": [ { "id", "title", "content", "start", "end", "status", "error", "mediaId", "path", "thumbnail" } ]',
      },
    ],
  },
  {
    title: 'For the owner of the server',
    text: 'Support tools. They answer 403 unless the key belongs to a team whose admins all are super admins of the server, and never work with an OAuth token. With such a key, the header x-queueup-org: TEAM_ID runs any request of this page for another team, and x-queueup-include-deleted: true also shows deleted data where it exists.',
    endpoints: [
      {
        title: 'Find a user',
        method: 'GET',
        path: '/users',
        text: 'Searches the users of all teams.',
        query: [{ name: 'name', required: true, text: 'Text to search for' }],
        exampleQuery: 'name=anna',
        returns: 'A list of users with their teams',
      },
      {
        title: 'Timeline of a post',
        method: 'GET',
        path: '/debug/posts/:id',
        text: 'What happened to a post, to find out why it failed.',
        params: [postId],
        returns: 'The timeline',
      },
      {
        title: 'Overview of the team',
        method: 'GET',
        path: '/debug/account',
        text: 'The team, its plan and its members.',
        returns: 'The overview',
      },
      {
        title: 'Health of the channels',
        method: 'GET',
        path: '/debug/channels',
        text: 'Which channels work and which need to be reconnected.',
        returns: 'The channels',
      },
      {
        title: 'Activity of the team',
        method: 'GET',
        path: '/debug/activity',
        text: 'The last 30 days if you leave out the dates.',
        query: [
          { name: 'from', text: 'First day' },
          { name: 'to', text: 'Last day' },
        ],
        returns: 'The activity',
      },
      {
        title: 'Reset credits',
        method: 'POST',
        path: '/credits/reset',
        text: 'Gives a team with a subscription its monthly credits back.',
        body: [
          {
            name: 'type',
            required: true,
            text: 'ai_images, ai_videos or clipping_minutes',
          },
        ],
        exampleBody: { type: 'ai_images' },
        returns: 'The result, or 404 when the team has no subscription',
      },
    ],
  },
];
