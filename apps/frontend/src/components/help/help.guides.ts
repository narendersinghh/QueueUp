// The user guides: the "?" of every page and the documentation pages show them.
// Put the exact name of a button, a tab or a page in **double asterisks**, and
// change it here too when it changes in the app
export type HelpGuideKey =
  | 'home'
  | 'calendar'
  | 'create-post'
  | 'channels'
  | 'creatives'
  | 'client-approval'
  | 'agent'
  | 'analytics'
  | 'media'
  | 'post-tools'
  | 'team'
  | 'settings'
  | 'logs';

export interface HelpTopic {
  id: string;
  title: string;
  text?: string;
  steps?: string[];
  tip?: string;
}

export interface HelpGuide {
  key: HelpGuideKey;
  title: string;
  summary: string;
  topics: HelpTopic[];
  // what graphic designers and content creators see instead of the topics
  creative?: HelpTopic[];
}

export const HELP_GUIDES: HelpGuide[] = [
  {
    key: 'home',
    title: 'Home',
    summary:
      'See what needs your attention today and what will be posted in the next days.',
    topics: [
      {
        id: 'first-steps',
        title: 'I am new here. Where do I start?',
        steps: [
          'Click **Add channel** and connect the first social media account.',
          'Click **Create post** on the **Calendar** page and write your first post.',
          'Choose the day and time, then click **Schedule for** with that date.',
        ],
        tip: 'A channel is one social media account, for example a Facebook Page or an Instagram account.',
      },
      {
        id: 'needs-your-attention',
        title: 'What does "Needs your attention" show?',
        text: 'It lists what waits for you: posts that were not published, channels whose login ended, and approved creatives that are ready to schedule. If the list is empty, you have nothing to fix.',
      },
      {
        id: 'failed-posts',
        title: 'A post was not published. What do I do?',
        steps: [
          'Click **See why** next to the message. The calendar shows only the failed posts.',
          'Open the post and read the reason.',
          'If the login of the channel ended, reconnect the channel first.',
          'Fix the post and save it. QueueUp asks if you want to post it now or change the date.',
        ],
      },
      {
        id: 'reconnect',
        title: 'What does "Reconnect" mean?',
        text: 'Social networks end a login after some time, or when the password changes. QueueUp cannot post to that channel until you log in again. Click **Reconnect** and log in with the same account.',
      },
      {
        id: 'quick-actions',
        title: 'What are the four big buttons?',
        text: '**Create a post** opens the post editor and **Review creatives** the work of your designers. **Make content with AI** opens the AI agent. **Make a client report** makes a monthly report for one client.',
      },
      {
        id: 'coming-up',
        title: 'See what will be posted next',
        text: '**Coming up** shows the next 7 days and how many posts each day has. Click a day to open it in the calendar. **See all scheduled posts** shows everything in one list.',
      },
      {
        id: 'find-something',
        title: 'Find a page, a client or a channel fast',
        text: 'Click **Search** at the top, or press Ctrl+K (⌘K on a Mac). Type a few letters and choose a result.',
        tip: 'On the calendar, press ? to see all keyboard shortcuts.',
      },
      {
        id: 'on-a-phone',
        title: 'Where is the menu on my phone?',
        text: 'The main pages are in the bar at the bottom of the screen. All other pages are behind **More**.',
      },
    ],
  },
  {
    key: 'calendar',
    title: 'Calendar',
    summary: 'See, move and check all posts of all channels in one place.',
    topics: [
      {
        id: 'new-post-on-a-day',
        title: 'Create a post on a certain day',
        text: 'Click an empty place in the calendar. The post editor opens with that day and time. You can also click **Create post** and choose the date later.',
      },
      {
        id: 'move-post',
        title: 'Move a post to another day',
        steps: [
          'Drag the post to another day or time and let it go.',
          'In the month view the time of the post stays the same.',
          'On a phone, open the post, change the date at the bottom and save.',
        ],
        tip: 'If you move a post that is already published, QueueUp asks what you want. **Reschedule the post** publishes it one more time.',
      },
      {
        id: 'statuses',
        title: 'What do Draft, Scheduled, Published and Failed mean?',
        text: 'A draft is saved, but it will not go out. A scheduled post goes out by itself on its date, and a published post is online. A failed post is not online, open it to read the reason.',
      },
      {
        id: 'failed-post',
        title: 'Why was my post not published?',
        steps: [
          'Click the red badge with the number of failed posts above the calendar.',
          'Open the post and read the reason.',
          'If the login ended, click the channel on the left to reconnect it.',
          'Open it, fix what the red line says and click **Try again now**. To send it later, change the date first.',
        ],
      },
      {
        id: 'only-one-client',
        title: 'See the posts of one client only',
        text: 'Click **Filter** and choose the client, the channels or the status. You can also use the button on the folder of a client on the left. Your active filters show above the calendar, remove one to see more.',
      },
      {
        id: 'post-actions',
        title: 'Copy, preview or delete a post',
        text: 'Move the mouse over a post to see its buttons: open, statistics, preview, duplicate and delete. On a phone they are in the menu of the post. Delete removes the post from QueueUp only, a published post stays online.',
      },
      {
        id: 'share-for-review',
        title: 'Show the planned posts to a client',
        steps: [
          'Open the menu with the three dots above the calendar and choose **Share for review**.',
          'Choose the client, the first and last day, and when the link expires.',
          'Click **Create review link** and send the link to the client.',
        ],
        tip: 'The answer of the client shows as a small badge on the post. Posts go out on their date even without an answer.',
      },
      {
        id: 'import-csv',
        title: 'Import many posts from a spreadsheet',
        steps: [
          'Open the menu with the three dots and choose **Import CSV**.',
          'Click **Download template** and fill in one row for each post.',
          'Save the file as CSV and add it.',
          'Check the list. Rows with an error are skipped.',
          'Import the posts.',
        ],
        tip: 'Write "draft" in the status column to import a post as a draft. **Export CSV** in the same menu saves the posts you see now.',
      },
      {
        id: 'client-report',
        title: 'Make a report for a client',
        steps: [
          'Open the menu with the three dots and choose **Client report**.',
          'Choose the client and the month.',
          'Click **Open printable report**, then **Print / Save as PDF**. For a spreadsheet, click **Download CSV**.',
        ],
        tip: 'The report shows the posts of the month and the reach, engagement and followers of each channel. Add your own logo in **Settings**, **Workspace & team**.',
      },
    ],
  },
  {
    key: 'create-post',
    title: 'Create a post',
    summary:
      'Write one post, choose its channels, and schedule it or post it now.',
    topics: [
      {
        id: 'write-and-schedule',
        title: 'Write and schedule a post',
        steps: [
          'Click **Create post** on the **Calendar** page.',
          'Choose the channels. If you have more clients, choose the client first.',
          'Write the text and add images or a video. The preview shows how it will look.',
          'Choose the date and time at the bottom.',
          'Click **Schedule for** with that date.',
        ],
        tip: 'On a phone, tap the eye to see the preview.',
      },
      {
        id: 'draft-or-now',
        title: 'Save a draft or post right away',
        text: '**Save as draft** keeps the post, but it does not go out. To publish at once, click the arrow next to the main button and choose **Post now to** your channels.',
      },
      {
        id: 'text-per-channel',
        title: 'Use another text on one channel',
        steps: [
          'Write the common text in the tab **All channels**.',
          'Open the tab of the channel and click **Edit content**.',
          'Change the text or the images for this channel only.',
        ],
        tip: '**Back to all channels** removes the special text and uses the common one again. You cannot undo this.',
      },
      {
        id: 'media',
        title: 'Add images, a video or a PDF',
        text: '**Insert media** opens your library, and you can also drop files in the editor. You can use images, MP4 videos and PDF files, up to 1 GB at a time. If AI images or Canva are set up, you find them there too.',
        tip: 'MOV videos and HEIC photos from an iPhone are not accepted. Save them as MP4 and JPG first.',
      },
      {
        id: 'network-settings',
        title: 'Reel, story, YouTube title, LinkedIn PDF: where?',
        text: 'Each network has its own choices in **Settings** below the text. There you choose post, reel or story, give the title and privacy of a YouTube video, or add a poll on LinkedIn. A PDF becomes a document on LinkedIn, other networks refuse it.',
        tip: 'On YouTube, the text of your post is the description of the video. YouTube needs exactly one video.',
      },
      {
        id: 'location',
        title: 'Add a place to a post',
        text: 'Choose a Facebook, Instagram or TikTok channel, then click **Add location** and search for the place. On a phone it is in **Channel settings**.',
      },
      {
        id: 'hashtags-signature-links',
        title: 'Use saved hashtags, signatures and short links',
        text: '**Hashtags** adds a saved group, **Add signature** adds a saved closing text. If your post has a link, QueueUp can ask to make it short, so you can count the clicks. You manage all of them on the **Post tools** page.',
      },
      {
        id: 'repeat-and-tags',
        title: 'Repeat a post or give it a tag',
        text: 'Click **Repeat** to post it again every day, every week or every month. Click **Add tag** to give the post a name with a colour, so you can recognise it in the calendar. On a phone both are behind the gear.',
        tip: 'If you change a repeating post, all its future posts change too.',
      },
      {
        id: 'first-comment',
        title: 'Add a first comment or a thread',
        text: 'Click the button below your text to add a comment. On networks with threads it adds the next post of the thread. **Delay comment** lets the comment wait some time before it is posted.',
      },
    ],
  },
  {
    key: 'channels',
    title: 'Channels',
    summary:
      'Connect the social media accounts of your clients and keep them working.',
    topics: [
      {
        id: 'add-channel',
        title: 'Connect a social media account',
        steps: [
          'Click **Add channel** on the **Calendar** page.',
          'Choose the client this account belongs to.',
          'Choose the network, log in and allow QueueUp to post.',
          'Choose the page or account if QueueUp asks for it. For Facebook, Instagram and LinkedIn you can choose more than one.',
        ],
        tip: 'If a network says **Not set up**, the person who runs this server has to add its keys first.',
      },
      {
        id: 'client-connects',
        title: 'Let a client connect without giving me the password',
        steps: [
          'Click the link button next to **Add channel** and choose the network.',
          'Choose the client and when the link expires.',
          'Click **Create link** and send it to the client.',
          'The client opens the link and logs in. The channel then shows up here.',
        ],
        tip: 'You never see the password of the client.',
      },
      {
        id: 'reconnect-channel',
        title: 'Reconnect a channel with a red mark',
        text: 'The red mark means that the login ended, so posts cannot go out. Click the channel, or choose **Reconnect channel** in its menu, and log in with the same account. Your planned posts stay.',
      },
      {
        id: 'login-expiry',
        title: 'When does the login of a channel end?',
        text: 'Open the menu of the channel. It shows if the login renews by itself or ends on a date. Admins get a message 7 days before a login ends.',
      },
      {
        id: 'test-channel',
        title: 'Check that a channel works',
        text: '**Check connection** in the menu of the channel tests the login and posts nothing. **Send test post** really publishes a short test. QueueUp deletes it again if the network allows it, if not, you get the link to delete it yourself.',
      },
      {
        id: 'move-to-client',
        title: 'Move a channel to another client',
        steps: [
          'Open the menu of the channel and choose **Move to a client**.',
          'Choose a client, or make a new one.',
          'Click **Save**.',
        ],
        tip: 'On a computer you can also drag the channel to the folder of another client.',
      },
      {
        id: 'posting-times',
        title: 'Set the usual posting times',
        steps: [
          'Open the menu of the channel and choose **Posting times**.',
          'Choose the hour and minutes and add the time.',
          'Click **Save changes**.',
        ],
        tip: 'QueueUp suggests the next free time when you create or copy a post.',
      },
      {
        id: 'disable-or-delete',
        title: 'Pause, rename or delete a channel',
        text: 'Open the menu of the channel. **Disable channel** pauses it until you enable it again, and posts planned for that time fail. **Delete** works only after you deleted all posts of the channel.',
        tip: '**Rename channel** changes the name in QueueUp only, not on the network.',
      },
    ],
  },
  {
    key: 'creatives',
    title: 'Creatives',
    summary:
      'Ask your designers for images and videos, review their work and schedule it.',
    topics: [
      {
        id: 'statuses',
        title: 'What do To make, To review, Needs changes and Approved mean?',
        text: 'To make and Needs changes wait for the designer. To review waits for you: look at it, then approve it or ask for changes. Approved is ready to schedule, and Scheduled means that a post was made with it.',
      },
      {
        id: 'request-creative',
        title: 'Ask a designer for a creative',
        steps: [
          'Click **Request a creative** and choose the client.',
          'Choose where it will be posted and write what you need.',
          'Choose who makes it. If you choose nobody, anyone can make it.',
          'Add a due date and click **Send request**.',
        ],
        tip: 'On a phone the button is called **Request**.',
      },
      {
        id: 'import-calendar',
        title: 'Make many requests from a content calendar',
        text: 'Click **Import calendar** and add your spreadsheet as a CSV file. Every row becomes one request. Check the columns and the rows before you create them.',
      },
      {
        id: 'review',
        title: 'Review a creative and ask for changes',
        steps: [
          'Open a creative in **To review**.',
          'Click a spot on the image and write what should change there. Click **Ask for this change**.',
          'For a change of the whole creative, click **Ask for changes**, write it and click **Send back**.',
          'If all is good, click **Approve**.',
        ],
      },
      {
        id: 'schedule-creative',
        title: 'Schedule an approved creative',
        steps: [
          'Open the approved creative.',
          'Click **Schedule**. The post editor opens with the files and the caption.',
          'Check the channels and the date, then schedule the post.',
        ],
        tip: 'The creative then shows if the post is published on each channel.',
      },
      {
        id: 'versions',
        title: 'See or bring back an older version',
        text: 'QueueUp keeps the last 5 versions of a creative. Open one and click **Compare with current** or **Restore this version**. A restored version has to be reviewed again.',
      },
      {
        id: 'client-brand',
        title: 'Save the logos, colours and fonts of a client',
        steps: [
          'Open the tab **Clients** and find the client.',
          'Click **Edit**.',
          'Add the logo, the same logo for dark backgrounds, the brand colours, the fonts and the brand notes, then save.',
        ],
        tip: 'You can choose a font or use **Upload a font** for your own file. Designers see all of this, and AI designs use it too. With two logos, each design gets the one that is easier to read on it.',
      },
      {
        id: 'design-with-ai',
        title: 'Make a design with AI',
        steps: [
          'Click **Design with AI** and choose the client.',
          'Write what it should show and choose the size.',
          'Choose **Design** if the text on it must be sharp and correct, or **AI picture** for a photo or a drawing.',
          'Start it and wait a minute or two. You can close the window meanwhile.',
          'Write what should change, or use the result.',
        ],
        tip: 'This needs an AI service, see **AI assistant** in Settings.',
      },
      {
        id: 'old-files',
        title: 'Are old files deleted?',
        text: 'Yes, files of creatives that nobody changed for some time are deleted, normally after 90 days. You get a reminder two weeks before, and the texts, notes and history stay.',
        tip: 'You can change the number of days in Settings under **Storage & clean-up**.',
      },
    ],
    creative: [
      {
        id: 'find-my-work',
        title: 'Where do I find my work?',
        steps: [
          'Open the page **Creatives**.',
          'Switch on **Only mine** to see only your work.',
          'Look at **To make** for new requests and at **Needs changes** for work that came back.',
        ],
        tip: 'The card shows the due date. **Overdue** shows what is late.',
      },
      {
        id: 'statuses',
        title: 'What do the statuses mean?',
        text: 'To make and Needs changes wait for you. In review means that your team looks at your work. Approved means that you are done, and Scheduled that a post was made with it.',
      },
      {
        id: 'hand-in-design',
        title: 'Hand in a design for a request',
        steps: [
          'Open the request and read the brief.',
          'If nobody makes it yet, click **Make this one**.',
          'Click **Upload your creative** and add your files.',
          'Write the caption if you were asked to.',
          'Click **Submit for review**.',
        ],
      },
      {
        id: 'submit-without-request',
        title: 'Hand in something nobody asked for',
        steps: [
          'Click **Submit creative**.',
          'Choose the client and where it will be posted.',
          'Add the files, the caption and a name.',
          'Click **Submit for review**.',
        ],
        tip: 'With more images, drag them into the right order. On a phone the button is called **Submit**.',
      },
      {
        id: 'read-notes',
        title: 'Read the notes and make the changes',
        text: 'Open the creative in **Needs changes**. The list shows every change, and its number is also on the image. Tick each change when it is done.',
      },
      {
        id: 'new-version',
        title: 'Upload a new version',
        steps: [
          'Open the creative and click **Upload new version**.',
          'Tick what you fixed.',
          'Add the new files and remove the old ones.',
          'Write what you changed and click **Submit for review**.',
        ],
        tip: 'Older versions are kept, the last 5 of them.',
      },
      {
        id: 'brand',
        title: 'Find the logo, colours and fonts of the client',
        text: 'Open a creative to see the brand of its client. There you can download the logo and copy the colour codes. The tab **Clients** shows the brand of every client you work for.',
      },
      {
        id: 'ask-question',
        title: 'Ask a question about a request',
        text: 'Open the creative and write your question under **Activity**, then click **Send**. Your team sees it there. The client does not see it.',
      },
      {
        id: 'canva-and-ai',
        title: 'Use Canva or AI for a design',
        text: 'With the Canva button you choose one of your own Canva designs, you connect your account once. **Design with AI** makes a design or a picture from your words. If you do not see Canva, it is not set up yet, ask your admin.',
      },
    ],
  },
  {
    key: 'client-approval',
    title: 'Client approval',
    summary:
      'Let clients see and approve your work with a link, without an account.',
    topics: [
      {
        id: 'which-link',
        title: 'Which link do I need?',
        text: '**Approval link** is one page for the creatives of a client, the link always stays the same. **Share for review** in the calendar shows the posts of some days, and that link expires.',
      },
      {
        id: 'get-approval-link',
        title: 'Give a client the approval link',
        steps: [
          'Open **Creatives** and the tab **Clients**.',
          'Click **Approval link** at the client.',
          'Click **Create link**.',
          'Copy it, or use **Share on WhatsApp** or **Email**.',
        ],
        tip: 'You send this link only once. New work shows up on the same page.',
      },
      {
        id: 'send-creative',
        title: 'Send a creative to the client',
        text: 'Open the creative and click **Send to client**. It now shows on the page of the client under "Waiting for you". Creatives that your team approved show there too.',
      },
      {
        id: 'what-client-sees',
        title: 'What does the client see?',
        text: 'The client sees the images, videos and captions as they will look on each network. The client does not see your internal comments, your team or other clients. Click **See what the client sees** to look at the page yourself.',
      },
      {
        id: 'client-answer',
        title: 'What happens when the client answers?',
        text: 'If the client approves, the creative is **Approved** and you can schedule it. If the client asks for changes, it goes to **Needs changes** with the notes of the client. Your team is told in both cases.',
        tip: 'The client cannot publish anything.',
      },
      {
        id: 'review-planned-posts',
        title: 'Let a client check the planned posts',
        steps: [
          'Open the **Calendar** and choose **Share for review** in the menu with the three dots.',
          'Choose the client, the days and when the link expires.',
          'Click **Create review link** and send it.',
        ],
        tip: 'The client can approve a post or ask for a change. Drafts are on the page too, marked as draft.',
      },
      {
        id: 'does-it-wait',
        title: 'Does a post wait for the approval of the client?',
        text: 'No. A scheduled post goes out on its date, with or without an answer. If the client must say yes first, keep the post as a draft until then.',
      },
      {
        id: 'turn-off-link',
        title: 'Stop a link',
        text: 'Open the same window where you made the link and click **Turn off**. The page stops working at once. A new link has another address, so you have to send it again.',
      },
    ],
  },
  {
    key: 'agent',
    title: 'Agent',
    summary:
      'Ask an AI assistant to write posts, plan a week, make images or explain numbers.',
    topics: [
      {
        id: 'new-content',
        title: 'Make a post or carousel with few AI costs',
        steps: [
          'Click **Make content with AI** on **Home**, or **New content** on **Creatives**.',
          'Choose the client, the channels and what to make, and say what it is about.',
          'Choose **New look**, or a layout you saved before.',
          'Click **Write the texts**. Correct the captions and the words of each slide.',
          'Click **Make the graphics**, then **Check and schedule**. The post editor opens with everything in it.',
        ],
        tip: 'The AI writes once and designs one graphic. The other slides, corrected words and saved layouts do not use AI.',
      },
      {
        id: 'layouts',
        title: 'Use a design again without AI',
        text: 'Click **Save as layout** below a finished design and give it a name. It then shows up for that client under **What should it look like?**, and only the words and the photo change.',
      },
      {
        id: 'ask-agent',
        title: 'Ask the agent for something',
        steps: [
          'Click a card to start, or write in the box what you need.',
          'Click **Channels** to choose the channels it is about.',
          'Add an image, a video or a PDF if it helps.',
          'Send your message and wait for the answer.',
        ],
        tip: 'Say which client, which topic and how many posts. The answer will be better.',
      },
      {
        id: 'plan-week',
        title: 'Plan a week of posts',
        steps: [
          'Click **Plan a week of posts** and answer the questions.',
          'Read the posts it suggests.',
          'Click **Review and schedule**. Each post opens in the editor.',
          'Change what you want, then schedule it.',
        ],
      },
      {
        id: 'does-it-post',
        title: 'Can it post something without asking me?',
        text: 'No. It first shows you the posts, and you check them in the editor. Click **Not now** if you do not want them.',
      },
      {
        id: 'fix-failed-posts',
        title: 'Let it look at failed posts',
        text: 'Click **Fix failed posts**. It explains in simple words why a post was not published and what you can do. The card shows only if a post failed.',
      },
      {
        id: 'make-images',
        title: 'Make images and designs',
        text: 'Ask for an image and choose the kind with **Graphics**. Design has sharp text and uses the brand of the client. AI picture is for photos and drawings, and text in it can be wrong.',
      },
      {
        id: 'brief-designers',
        title: 'Make requests for my designers',
        text: 'Click **Brief my designers** and paste your content calendar. The agent prepares the requests, and you check them.',
      },
      {
        id: 'old-chats',
        title: 'Find, rename or delete a chat',
        text: 'Your chats are in the list next to the conversation. Open the menu of a chat to rename or delete it. Posts you made in a chat stay in the calendar.',
      },
      {
        id: 'not-working',
        title: 'Why does the agent not work?',
        text: 'The agent needs an AI service with its own key and credits. The person who runs this server sets it up once in Settings under **AI assistant**.',
      },
    ],
    creative: [
      {
        id: 'new-content',
        title: 'Make a post or carousel with few AI costs',
        steps: [
          'Click **New content** on **Creatives**.',
          'Choose the client, the channels and what to make, and say what it is about.',
          'Choose **New look**, or a layout you saved before.',
          'Click **Write the texts**. Correct the captions and the words of each slide.',
          'Click **Make the graphics**, then **Send for review**. Your social media manager gets it.',
        ],
        tip: 'The AI writes once and designs one graphic. The other slides, corrected words and saved layouts do not use AI.',
      },
      {
        id: 'layouts',
        title: 'Use a design again without AI',
        text: 'Click **Save as layout** below a finished design and give it a name. It then shows up for that client under **What should it look like?**, and only the words and the photo change.',
      },
      {
        id: 'what-to-make',
        title: 'Ask what I should make next',
        text: 'Click **What should I make?**. The agent lists the requests you still have to make, with the first due date on top.',
      },
      {
        id: 'what-to-change',
        title: 'Ask what I have to change',
        text: 'Click **What has to change?**. The agent lists the open notes of your creatives and tells you what to do.',
      },
      {
        id: 'write-caption',
        title: 'Write a caption',
        steps: [
          'Click **Write a caption**, or write what the post is about.',
          'Add your image if you want.',
          'Ask for a shorter or friendlier text until you like it.',
          'Click **Copy** and paste it in your creative.',
        ],
      },
      {
        id: 'make-image',
        title: 'Make an image',
        text: 'Click **Make an image** and say what it should show. With **Graphics** you choose the kind: Design has sharp text, AI picture is for photos and drawings.',
        tip: 'Check the text in an AI picture, it can be wrong.',
      },
      {
        id: 'who-sees-chats',
        title: 'Can the agent post or schedule for me?',
        text: 'No. In your account it cannot post, schedule or approve. It helps you with ideas, captions and images.',
      },
    ],
  },
  {
    key: 'analytics',
    title: 'Analytics',
    summary: 'See how many people your channels and posts reach.',
    topics: [
      {
        id: 'see-numbers',
        title: 'See the numbers of a channel',
        steps: [
          'Choose the channel on the left.',
          'Choose the period, for example **30 Days**.',
          'Click a number to see it in the chart.',
        ],
        tip: 'Some networks do not offer every period.',
      },
      {
        id: 'which-days',
        title: 'Which days do the numbers cover?',
        text: 'The dates are above the numbers, with the days they are compared with. Some networks give their numbers late, YouTube by about 3 days. **7 Days** on YouTube is then the last 7 days it has numbers for, compared with the 7 days before.',
      },
      {
        id: 'best-posts',
        title: 'Find my best posts',
        text: 'Look at **Top posts**. Click the name of a column to sort the list by it. Click a post to open it.',
      },
      {
        id: 'one-post',
        title: 'See the numbers of one post',
        text: 'Open the **Calendar**, find the published post and choose **Post statistics**. If your links were made short, you see the clicks there too.',
      },
      {
        id: 'no-numbers',
        title: 'Why do I see no numbers?',
        text: 'If the login of the channel ended, click **Reconnect channel**. Some networks do not share their numbers with other tools.',
      },
      {
        id: 'numbers-differ',
        title: 'Can the numbers go into a client report?',
        text: 'Yes. The client report has the reach, engagement and followers of every channel, and the posts of the month. You find **Client report** in the menu above the calendar.',
      },
    ],
  },
  {
    key: 'media',
    title: 'Media',
    summary: 'Keep all images, videos and PDF files in one library.',
    topics: [
      {
        id: 'upload-files',
        title: 'Upload files',
        text: 'Click **Upload** or drop files on the page. You can add images, MP4 videos and PDF files, up to 1 GB at a time.',
        tip: 'MOV videos and HEIC photos from an iPhone are not accepted. Save them as MP4 and JPG first.',
      },
      {
        id: 'find-file',
        title: 'Find a file',
        text: 'Search by file name, or choose a client, a channel or a type. If you choose a client, you see its own files and the files its posts and creatives use. **Clear filters** shows everything again.',
      },
      {
        id: 'post-from-media',
        title: 'Create a post with a file',
        steps: [
          'Click the file.',
          'Click **Create post**.',
          'The post editor opens with the file in it, at the next free time.',
        ],
        tip: 'For more files, click **Select**, tick them and then click **Create post**.',
      },
      {
        id: 'move-to-client',
        title: 'Move files to a client',
        steps: [
          'Click **Select** and tick the files.',
          'Click **Move to client** and choose the client.',
        ],
      },
      {
        id: 'alt-text',
        title: 'What is alt text?',
        text: 'It describes the image in a few words for people who cannot see it. Click a file, write the text and save it.',
      },
      {
        id: 'delete-files',
        title: 'What happens when I delete a file?',
        text: 'It leaves the library at once and is removed from the server later, normally after 30 days. Posts and creatives that use it keep it. **Where it is used** shows them before you delete.',
      },
    ],
  },
  {
    key: 'post-tools',
    title: 'Post tools',
    summary: 'Save what you use often and let QueueUp do some work by itself.',
    topics: [
      {
        id: 'hashtag-groups',
        title: 'Save a group of hashtags',
        steps: [
          'Open **Hashtag groups** and click **Add a hashtag group**.',
          'Give it a name, choose the client and write the hashtags.',
          'Click **Save**.',
          'In the post editor, click **Hashtags** to add the group.',
        ],
        tip: 'Instagram allows at most 30 hashtags in one post.',
      },
      {
        id: 'signatures',
        title: 'Add the same text at the end of every post',
        text: 'Open **Signatures** and click **Add a signature**. You can let QueueUp add it to every new post by itself, or add it yourself in the post editor.',
      },
      {
        id: 'post-templates',
        title: 'Use a template for posts you write often',
        steps: [
          'Open **Post templates** and click **Add a template**.',
          'Choose the channels and write the text.',
          'Click **Save template** and give it a name.',
          'Next time you create a post, choose the template first.',
        ],
        tip: 'A template has no date, and the same text for every channel.',
      },
      {
        id: 'short-links',
        title: 'Make links short',
        text: 'Short links are nicer to read, and you see how many people clicked. In **Short links** you choose if QueueUp asks every time, always does it or never does it.',
        tip: 'Only admins can change this. It works only if a short link service is set up on this server.',
      },
      {
        id: 'auto-post',
        title: 'Make posts from a blog or news page',
        steps: [
          'Open **Auto post** and click **Add a feed**.',
          'Paste the address of the RSS feed. This is a list of new articles that many websites have.',
          'Choose if AI writes the text or if you write it.',
          'Choose the channels and save.',
        ],
        tip: 'New articles become drafts in your calendar. Check them and schedule them yourself.',
      },
      {
        id: 'auto-actions',
        title: 'Repost or reply when a post is popular',
        steps: [
          'Open **Auto actions** and choose a channel.',
          'Click **Set up** at the action you want.',
          'Choose how many likes the post needs.',
          'Click **Turn on**.',
        ],
        tip: 'Only some networks allow this, for example X, Bluesky, Threads and LinkedIn Pages.',
      },
    ],
  },
  {
    key: 'team',
    title: 'Team and workspaces',
    summary:
      'Invite people, choose what they can do and keep teams apart. For admins.',
    topics: [
      {
        id: 'invite',
        title: 'Invite someone to the team',
        steps: [
          'Open Settings, then **Workspace & team**, and click **Invite someone**.',
          'Write the email address and choose what the person can do.',
          'For a designer or content creator, choose all clients or only some of them.',
          'Click **Send invitation link**.',
        ],
        tip: 'Without an email you get a link to send yourself. An invitation works once and for 7 days.',
      },
      {
        id: 'roles',
        title: 'What can each role do?',
        text: 'An admin can do everything in this workspace and manages the team. A social media manager plans posts and approves creatives for every client. Graphic designers and content creators hand in their work, they cannot post, schedule or approve.',
      },
      {
        id: 'limit-clients',
        title: 'Let a designer see only some clients',
        text: 'Click **Edit** at the person, choose **Only some** and tick the clients. This works for graphic designers and content creators. Admins and social media managers always see every client.',
      },
      {
        id: 'invitation-not-arrived',
        title: 'The invitation did not arrive',
        text: 'Look under **Waiting to join**. There you can copy the link and send it yourself, or send the email again. If the 7 days are over, renew the invitation.',
      },
      {
        id: 'view-as',
        title: 'See QueueUp as another person',
        text: 'The Super Admin of the workspace can choose **View as** at a person to see what that person sees. Click **Back to my view** to stop.',
        tip: 'What you do meanwhile is done in the name of that person. The activity log keeps your name too.',
      },
      {
        id: 'remove-person',
        title: 'Remove someone from the team',
        text: 'Click **Remove** at the person. The person cannot open this workspace anymore. Admins can only change people with a lower role than their own.',
      },
      {
        id: 'workspaces',
        title: 'What is a workspace?',
        text: 'A workspace has its own channels, posts, clients and team. If you are in more than one, switch between them at the top of the page. Only the person who runs this server can add one with **New workspace**.',
      },
    ],
  },
  {
    key: 'settings',
    title: 'Settings',
    summary:
      'Change your account, the look of QueueUp and how it works for your team.',
    topics: [
      {
        id: 'who-sees-what',
        title: 'Why do I not see all settings?',
        text: 'Only admins see **Workspace & team**. Updates, the setup check and the AI service are only for the person who runs this server, called the instance admin.',
      },
      {
        id: 'password-email',
        title: 'Change my password or email address',
        steps: [
          'Open **My account** and find the part about signing in.',
          'Click **Change password** or **Change email**.',
          'For a new email address, type the 6-digit code we send to it.',
        ],
        tip: 'Forgot your password? Click **Email me a link** and choose a new one within 20 minutes.',
      },
      {
        id: 'notifications',
        title: 'Choose which emails I get',
        text: 'Open **My account** and look at **Email notifications**. You can switch off emails about published posts, failed posts and streaks. The bell at the top always shows your latest messages.',
        tip: 'Keep **Failure emails** on, so you know when a post did not go out.',
      },
      {
        id: 'timezone-theme',
        title: 'Change the timezone, date format or colours',
        text: 'The timezone and the date format are in **My account**. All times in QueueUp use your timezone. In **Appearance** you choose Mix, Light or Dark, for this device only.',
      },
      {
        id: 'ai-service',
        title: 'Which AI service should I use?',
        steps: [
          'Open **AI assistant**. Only the instance admin can do this.',
          'Choose a service. With OpenAI, one key works for texts and images.',
          'Make a key on the website of the service and paste it.',
          'Click **Check and save**.',
          'If your service only writes, add a second one for images.',
        ],
        tip: 'You pay the AI service for what you use. A chat subscription, for example ChatGPT Plus, does not include it.',
      },
      {
        id: 'canva',
        title: 'Use Canva in QueueUp',
        text: 'The instance admin sets it up once in **Design & media tools**. After that everyone sees a Canva button at posts, media and creatives. Each person clicks **Connect Canva** once with their own account.',
      },
      {
        id: 'storage',
        title: 'How long are files kept?',
        text: '**Storage & clean-up** shows after how many days files of old creatives and deleted media are removed. You can also keep the files of creatives forever. Admins set there how long the logs are kept.',
      },
      {
        id: 'setup-and-updates',
        title: 'Check the setup and update QueueUp',
        text: '**Setup check** shows which networks are ready and what is missing for the others. **Updates** shows if there is a newer version, click **Update now** to install it. Both are for the instance admin.',
        tip: 'QueueUp is away for about a minute during an update. Posts that are due meanwhile go out right after.',
      },
      {
        id: 'other-tools',
        title: 'Connect other tools',
        text: '**API & developers** lets tools like Zapier, Make or an AI chat create posts. **Webhooks** tells another tool that a post was published. Most people do not need this.',
        tip: 'The API key is like a password, never share it. Only admins can see it.',
      },
    ],
    creative: [
      {
        id: 'password-email',
        title: 'Change my password or email address',
        steps: [
          'Open **My account** and find the part about signing in.',
          'Click **Change password** or **Change email**.',
          'For a new email address, type the 6-digit code we send to it.',
        ],
        tip: 'Forgot your password? Click **Email me a link** and choose a new one within 20 minutes.',
      },
      {
        id: 'notifications',
        title: 'Choose if I get emails',
        text: 'Open **My account** and look at **Emails about creatives**. It covers new requests, changes to make, approvals and due dates. The bell at the top shows your messages even if the emails are off.',
      },
      {
        id: 'profile-timezone',
        title: 'Change my name, picture or timezone',
        text: 'All of them are in **My account**. Due dates and times in QueueUp use your timezone.',
      },
      {
        id: 'appearance',
        title: 'Use dark or light colours',
        text: 'Open **Appearance** and choose Mix, Light or Dark. It changes only this device.',
      },
      {
        id: 'missing-settings',
        title: 'Why do I see only two settings pages?',
        text: 'The other pages are about channels, the team and the server. Ask an admin of your team if something there has to change.',
      },
    ],
  },
  {
    key: 'logs',
    title: 'Logs',
    summary: 'See who did what and what went wrong. Only admins can open it.',
    topics: [
      {
        id: 'who-did-what',
        title: 'See who changed or deleted something',
        steps: [
          'Open the tab **Activity log**.',
          'Choose the person, the category or the days, or search for a word.',
          'Click an entry to see the details.',
        ],
      },
      {
        id: 'what-went-wrong',
        title: 'See what went wrong',
        text: 'Open the tab **Error logs**. Every line is one problem, with the time and the place where it happened. If it happened more often, you see how many times.',
      },
      {
        id: 'levels',
        title: 'What do Error, Warning, Open and Resolved mean?',
        text: 'An error means that something did not work, a warning is less serious. Open problems still wait for someone. Resolved means that someone marked the problem as done.',
      },
      {
        id: 'mark-resolved',
        title: 'Clean up the list of errors',
        text: 'Click **Mark resolved** when a problem is fixed. This only sorts the list, it does not repair anything. **Reopen** brings it back.',
      },
      {
        id: 'send-to-support',
        title: 'Send an error to someone who can help',
        steps: [
          'Open the error and click **Copy as text**.',
          'Paste it in an email or a chat.',
          'For all errors at once, click **Download all (.txt)**.',
        ],
        tip: 'Read the text before you send it. It can have names of people and channels in it.',
      },
      {
        id: 'how-long-kept',
        title: 'How long are the logs kept?',
        text: 'The number of days is shown on the page. Admins can change it in Settings under **Storage & clean-up**.',
      },
    ],
  },
];
