# Changelog

QueueUp versions follow [semantic versioning](https://semver.org). Each release is a `vX.Y.Z` tag on GitHub; the image built from it is published as `:vX.Y.Z` and `:latest`.

## Unreleased

- **A calmer dark look:** nearly black, with a tint of blue in the corner, and clearer outlines around fields and buttons. On a phone the main pages are in a bar at the bottom.
- **Help on every page:** the *?* at the top opens short instructions for the page you are on, next to your work. The same guides are in the documentation under */docs*. The texts that explained a tool on its page are only there until you made the first one.
- **Home** starts with what needs your attention.
- **New content in three steps:** choose the client, channels and topic, check the texts, check the graphics. The AI writes the captions and all slides in one request and designs only one graphic, QueueUp puts the other slides into the same design itself. Then the post editor opens with everything filled in, or it is sent for review.
- **Saved layouts:** keep a design as a layout of the client and use it again with other words and photos, without AI. Words of a finished design can be corrected without AI too, also by the Agent.
- **Another AI model for designs** can be set in Settings → AI assistant, so that a cheaper one can write the texts.
- **Creating and changing posts:** the client comes first, a failed post says why and has **Try again now**, the time of all channels of a post can be changed at once and undone, disconnected channels can be reconnected right there, and the time zone is always shown.
- **YouTube:** when there are no numbers the reason is shown, Views is the first number, **Notify subscribers** can be switched off, and **Send test post** uses a private video that is deleted again.
- **Fixes:** changing the day of one channel of a post no longer moves the others, long messages are shown completely, likes and views of Instagram are not counted twice in the report of a month with 31 days, and technical errors of a post are no longer in public answers.
- **Analytics:** the real dates are shown above the numbers, with the days they are compared with, always as many days right before. *7 Days* of YouTube is the last 7 days it has numbers for. *Average View Duration* is shown in seconds or minutes.
- **Fixed: connecting an assistant with a sign-in instead of the API key** did not work when the API is under a path of the domain, like `/api`. **Servers with their own nginx configuration** need the new `/.well-known/` block of `var/docker/nginx.conf`.
- **Client brands over MCP:** `clientBrandTool` saves the website, about text, brand notes, colours, fonts and logo of a client, for admins only.
- **A second logo for dark backgrounds** for every client, also in `clientBrandTool` (`logoDark`). Each design gets the logo that is easier to read on it.
- **Client cards** show the first four lines of the business text and the brand notes, the rest opens with *Read more*.
- **Two more fonts** for every client: Archivo and Instrument Serif.
- **The Agent knows the client and uses far fewer tokens:** the business, brand guidelines, colours and fonts of the client and the chosen channels with their text limits come with every message, so it writes and designs for them right away. Everything else it can do (scheduling, lists of posts, analytics, creative requests, Canva, videos) is loaded only when you ask for it, and earlier messages are not sent twice. It can design carousels: first the texts of the slides, then each slide in the look of the first. Claude is now used through its own API, which has a discount for repeated text.
- **Creatives:** scheduling one opens the post with its client and channels, a new version replaces the old file unless you keep it, the client sees what they asked to change, forms say what is missing next to the field, and a note that was not sent is kept. Designers and content creators start with *Mine and unassigned*, and whoever took an open request hears about the answers to it. The filters of Creatives and Media are in the address, so a filtered page can be shared.
- **Channels and settings:** *Add channel* and the check boxes work with the keyboard, a failed *Reconnect* says why in a window that stays, the error log names the client and channel, *Ctrl+K* shows disconnected channels first, and the channel and period of Analytics are in the address. Removing or disabling says what happens before you confirm.
- **Client report:** it now has the reach, engagement and followers of each channel, with your own logo (*Settings → Workspace & team*) or the name of your workspace instead of the QueueUp logo, also on the pages your clients open. X charges for reading its numbers, so those are only loaded when you click *Load numbers*.
- **Fixed:** Facebook, Instagram and Threads charts showed every day one day late, daily averages looked like totals, *Last active* never changed, and a failed post could be without a reason.
- **Security:** when a person is removed from a workspace, the apps they connected to it lose their access too.
- **Show or hide a password** while you type it: on the sign-in page and everywhere else you enter your password.
- **Change your email and password** in Settings → My account. A new email address is confirmed with a code first. Whoever does not remember the current password gets a link by email from the same window. The link of a *Forgot password* email also works while you are signed in.
- **Settings are rearranged** into *You*, *Workspace*, *Connections* and *This server*, and every entry says what it is for. The name of the workspace, its members and invitations are on one page (*Workspace & team*). The AI assistant is with the other connections. Everything that is deleted by itself is on one page (*Storage & clean-up*). Old links still open the right page.
- **Post tools** is a new page in the main menu: hashtag groups, signatures, post templates, short links, Auto Post and Auto actions moved there from Settings, each with how it works in three steps. In the post editor the hashtag button has its name, and *Save as a group* saves the hashtags of the open post.
- **Separate workspaces:** the instance admin creates an empty workspace in Settings → Workspace & team, also with `DISABLE_REGISTRATION` on, so the reviewer of an app can test without seeing client data. A workspace can be renamed, and deleted when it has no channels.
- **Deleted media files are really removed:** 30 days after a file is deleted in Media, it is removed from the storage too, unless a post, a creative or a setting such as a brand logo still uses it. This also cleans up files that were deleted earlier.
- **Buttons are easier to see:** they no longer have the colour of the page behind them, in all three themes.
- **Analytics** shows the clients and channels in the same panel as the calendar.
- **No sign-in with Google:** the button is gone from the sign-in, sign-up and invitation pages. An account that was made with it gets a password through *Forgot password* and stays the same account.
- **View as a member:** the super admin of a workspace clicks *View as …* next to a member in Settings → Workspace & team and sees and does what that person can, with *Back to my view* on top of every page. The activity log says who really did it. Profile, password, notifications, sign-ins of other apps and the Canva account of the person stay closed.
- **Windows close without a question** when nothing in them was changed. Only a post, form, import or posting times with changes that are not saved ask first.
- **Media loads fast:** the library, the post editor, Creatives and Analytics show small versions of pictures instead of the full files. They are made from the uploads that are there already; the originals are still what gets published. Only with local storage.
- **Media:** a PDF is shown large enough to read (with a link where the browser can't show one, such as Android), *Create Post* starts a post from one or more files, and the file details have arrows to the next file and the real size of a picture.
- **Calendar:** repeating posts are in the list view, once, on their next date. A post has a menu with its actions on phones. Dragging in the month view keeps the time, a failed move says so, and drafts whose date passed stay in the list for 30 days.
- **Fixed: a new post could repeat** because the post opened before it did, *All clients* could show an empty calendar, deleting a posting time could remove another one, and a post with a tag made in the editor could not be saved.
- **Post templates** keep their images and delays, and *Duplicate* keeps the channel, its settings and tags.
- **Connecting a channel:** a refused or cancelled connection no longer says *Channel Connected!*, a failed save shows its reason above the pages so it can be tried again, and it says which pages could not be added.
- **Post editor:** a post can be written, dated and scheduled with the keyboard only. The previews of Facebook, LinkedIn, Instagram, Pinterest and YouTube show several pictures as the network does, without stock pictures or an invented blue tick. Lists that are empty (Discord, Slack and others) say what to do.
- **CSV imports** read accents of files saved by Excel on Windows and name the columns they don't know.
- **Creatives:** the logo, colours and fonts of the client are on the creative, people who don't work for a client are no longer offered for it, the search finds clients, and opening a scheduled creative again warns that its post stays on the calendar.
- **Auto actions** can be deleted and are described in plain words. **On Bluesky** the likes are checked up to three times during the first day, as on X and LinkedIn; it was once, so more posts can be reposted or replied to than before.
- **Fixed: repeating posts went out late** on channels with an auto action: the waiting times of the likes checks (6, 12 and 18 hours) were added to each other and to the repeat. Posts scheduled from now on use the new publishing workflow; a repeating post that runs already keeps the old one until it is saved again.
- **Settings → General:** your name and picture.
- **Home and Analytics:** *Reconnect* starts the login of that channel right away.
- **When something fails, the app says so** and keeps what was typed, instead of loading forever or showing a success message. While the server restarts, the app shows that and opens again by itself.
- **Sign in:** people who are signed out get the sign in page instead of the sign up page and come back to the page they opened, new passwords need 8 characters (existing ones keep working), and an expired reset link offers a new one.
- **Security:** only a reset link can change a password, not another token of the same person, and a profile picture has to be a file of the own team.
- **Keyboard and screen readers:** dialogs keep the focus and close with Escape, and labels belong to their fields.
- **Design with AI:** describe a graphic and the text service (Claude, OpenAI, Gemini and so on) designs it with sharp texts, in the size and with the logo, colours and fonts of the client. Say what should change, then save it or send it for review. In Creatives, next to every upload field, in the post editor and in the Agent. No image service is needed.
- **The Agent chooses how to make a graphic:** a design, or a picture of the image service. *Graphics* in the message box makes it always use one of them.
- **Canva:** choose a design from your own Canva account in Creatives, the post editor and Media, as images, PDF or video, or start a new one in the right size and pick it up when it is finished. An instance admin sets it up once in Settings → Integrations, then everyone connects their own account. Canva has to review the app before people other than its maker can count on it.
- **The Agent works in your Canva:** it finds your templates and designs, fills a template with texts and images, puts a design it made in your Canva as an editable copy, and brings designs into the media library. *Graphics → Canva* makes it always do so. Not over MCP, because a key belongs to the organization and Canva to a person.
- **Brand of a client:** logo, colours, a font for headings and one for other text, from 18 Google fonts or your own font files.
- **Clients approve creatives on their own page, without an account:** anyone who works on a creative clicks *Send to client* and it is on the page of that client. Each client has one link that stays the same, a manager sends it once. The page is compact and shows each creative as a preview of the post on its channel. The client approves it or asks for changes, also with a click on a spot of the image. The answer goes straight to the creative, the team is notified, and managers can turn the link off at any time.
- **PDFs:** upload one in Creatives, the post editor, Media or the Agent, review it page by page and post it on LinkedIn as a document, with its own title. The other platforms refuse a PDF with a clear message before anything is scheduled. **Servers that use their own nginx configuration for `/uploads/`** need the new `.pdf` block of `var/docker/nginx.conf` to show PDFs inside the app.
- **X: check connection** in the channel's menu, without a public test post. X charges about $0.01 for it, so it only runs when you click it, never daily.
- **X credits:** the balance is read with the login of a connected X channel when only the OAuth 2.0 keys are set (X doesn't say whose balance that is for a login of someone else than the app's owner, so compare it once with console.x.com); `X_BEARER_TOKEN` is listed as an optional key with the steps to get it. It is checked every day (every hour while it is low): the instance admins get an email and a notification below a limit set in Setup check ($5 at first) and again at $0. Scheduling a post to X without credits asks first.
- **Activity log:** every entry reads as a sentence with the channel and the result, such as *Sent a test post to digitalnil (X)*, also the entries written before.
- **Creatives show what happened to the post:** posted (with the link), scheduled, failed or deleted, per channel.
- **Creatives:** designers and content creators can suggest a posting date, managers can fix a caption and approve it in one step (*Save and approve*), the board can be sorted by due or posting date and filtered to what is overdue, and people are reminded a day before a due date and managers once it has passed.
- **Sharper images:** designs are kept up to 2048 pixels (it was 1000), and X gets JPEG instead of a 256-colour GIF.
- **Alt text** is sent to Facebook, Threads and X too.
- **Facebook:** a post with a video next to other files is refused with the reason, files were dropped without a word before.
- **Uploads:** a MOV video or an iPhone HEIC photo is refused with what to do instead.
- **Simpler AI setup:** one form in three steps (choose a service, get a key, check), with links to where the key is made and paid. One key covers texts and images with OpenAI, OpenRouter, Gemini and now Grok too (when Grok writes your texts, it now makes the images as well, unless another service is chosen for them). When the service only writes, a second one can be added just for images, also from the Agent or the *AI Image* button at the moment an image is asked for. *Make a test image* shows that it really works.
- **Fixed: OpenAI images.** OpenAI retired the image model that was used on December 1, 2026. The current one is used, and when a model is retired again the next one is tried.
- **Clear reasons when an image fails** (account not verified, no billing, no credit). The *AI Image* button of a post showed nothing before.
- **The design editor is removed** from the Agent, the post editor and the media fields, and its AI image call from the API. Images are made with AI or uploaded. `NEXT_PUBLIC_POLOTNO` is no longer used.
- **Logs** is back in the side strip for admins, above Settings.
- **Any AI service:** Settings → AI assistant works with OpenAI, OpenRouter, Claude, Gemini, Grok, Mistral, DeepSeek, Groq and any other service with an OpenAI-compatible address, such as your own Ollama. Choose the service, the key and the model there or right on the Agent page, without editing the server files or restarting. The key is checked first (wrong key, no credit, a model that can't work with the Agent), stored encrypted and never shown again. Images can use another service than texts. A saved OpenAI key and `OPENAI_API_KEY` keep working.
- **Agent for designers and content creators:** they can go through their briefs and notes, write captions, make images and send creatives for review. They can't post, schedule or approve with it, and their chats are their own.
- **Agent chats are private to their organization on every path:** the chat runtime kept recent chats in memory without an owner, so a signed-in user with the technical skill could list and read those of others on the same server. Closed for everyone.
- **Clients in Creatives:** cards in a row have the same height.
- **Team invitations:** *Settings → Teams* shows who was invited and did not join yet, with their role, until when the link works, and buttons to copy the link, send it again or cancel it. The link opens a page of its own where the person only enters their name and a password, or the password of the account they have. It no longer asks for a company name, and they only see the team that invited them. An invitation works once, for 7 days, and only for the invited address. Links sent before the update keep working until they expire. Invitations also work when `DISABLE_REGISTRATION` is on.
- **Team members:** the list shows names, when someone was last active and who did not activate their account. Only admins can invite and remove people, now also checked by the server.
- **Analytics by client:** the channels are in one folder per client, as in the calendar.
- **Media:** filters for client, channel and type. A client's view shows what its posts and creatives use, and the files put in its folder: uploads made while the client is chosen, or files moved there. Several files can be moved or deleted at once, and a file shows its details.
- **API & developers** explains what each part is for and when you need it, with steps per assistant.
- **Public documentation** at `/docs`, filled in with your own address: connecting an AI assistant, the API, automations, webhooks and OAuth apps. The links are in Settings → Legal pages, where you can add your own notes. The links to other documentation and the third-party command line tool are gone from the app; the API works as before.
- **Headings** have normal letter spacing.
- **Home:** a new start page with the four things you do most (create a post, review creatives, plan with the agent, make a client report), what goes out in the next 7 days, and what needs your attention: failed posts, channels to reconnect, approved creatives to schedule. New workspaces see three first steps instead.
- **Creatives:** graphic designers and content creators submit images, videos and captions per client and channel; the social media manager approves them or asks for changes with notes pinned on the image, then schedules or posts them right away. The five versions before the current one can be compared and restored. Managers can also send a brief with a due date to one or more people, for example a designer for the image and a writer for the caption, and each client has a page with its networks, website and brand notes.
- **Creative requests from a content calendar:** *Creatives → Import calendar* turns every row of a CSV into a request. It recognises the usual column names (they can be changed), several date formats, short channel names and team names, keeps the other columns in the brief, and shows every row before anything is sent. A row that is on the board already is not created twice. The planned date is filled in when the approved creative is scheduled.
- **Creative requests from the agent and MCP:** `creativeTeamTool` lists the designers and content creators, `creativeRequestTool` creates up to 50 requests at once.
- **Old creative files are deleted** after 90 days without a change or comment. Settings → Creatives sets another period or keeps them forever. Files of posts that still have to go out or went out (or failed) in that period, of templates and of other creatives stay, as do captions, notes and history; the creative shows a reminder two weeks before.
- **New roles:** *Graphic designer* and *Content creator* (one person can be both) in Settings → Teams, for all clients or chosen ones. They reach Creatives and their own profile only; the server refuses everything else. Existing members keep their access.
- **Simpler calendar:** one *Filter* button for status, client and channels, with each active filter shown and removable; Day, Week, Month and List in one switcher; review links, client reports and CSV import/export in the "…" menu. Month cards use two lines and show only the weeks of the month, a day number opens that day, posts show a thumbnail in the week, day and list views, and free slots of the day view are one line.
- **Agent:** redesigned, with a searchable chat list (rename, delete), channels chosen in the message box, suggestions to start from, and results shown as cards. An answer can be opened in the post editor.
- **Create post:** channels show their names, the main button says what is missing, and warnings appear only once something is written.
- **Clearer names:** *Sets* are now *Post templates*, *Plugs* are *Auto actions*, *Agents / Dev* is *API & developers*.
- **Side strip:** one matching icon set.
- **Fixed: the theme menu and the other top bar menus** open above the calendar, not behind its day headers.
- **Renamed to QueueUp everywhere:** texts, translation keys, packages, internal names, environment variables and API headers. The old variable and header names still work. In `docker-compose.yaml` the containers are named `queueup*`; the services, network, volumes and database keep their names, so an existing install keeps its data.
- **LinkedIn API version 202611.** One shared constant (`LINKEDIN_VERSION` in `linkedin.provider.ts`) for every call. Version 202601 ends on January 15, 2027, and comments still used 202306.
- **LinkedIn daily limits:** Settings → System → Setup check shows today's API calls of the app and of the busiest login. Page analytics are kept 6 hours, and the last ones are shown when LinkedIn doesn't answer. A reached daily limit says so, with the time it resets, and is not retried. `LINKEDIN_PAGE_DAILY_CALLS` sets another limit than the Development tier's 500.
- **LinkedIn login end date:** the end of the refresh token is saved, the channel menu shows "Login renews until ...", and admins are warned 7 days before. Channels connected earlier get the date with their next renewal or reconnect.
- **LinkedIn posts:** image alt text, link cards (title, description and picture, read from the page when left empty), polls, and an audience for Page posts (location, seniority, job function).
- **Reconnect several Pages at once:** the page picker marks the broken ones "Reconnect", with a *Select all broken* button.
- **Fixed: Instagram channels marked to be reconnected by mistake.** The connection check sent Instagram's two stored tokens as one, so the daily check marked every working Instagram channel and their posts failed. It now sends the page token only. After the update, every marked channel is checked once and the mark is removed when its stored login works; no reconnect is needed. *Check connection* also works on a marked channel and removes the mark. Posts that failed meanwhile are not sent again on their own.
- **Fixed: the MCP connector's `postsListTool`** answers in pages of 50 (`total`, `page`, `limit`, `hasMore`), as the connector expects.
- **Check connection** in each channel's menu checks the login without posting (Facebook Pages, Instagram, LinkedIn, LinkedIn Pages, YouTube, Threads), so Instagram can be checked without a post that can't be deleted. A refused login gets the red reconnect mark. A **daily connection check** does the same for every channel of those platforms, so dead logins are flagged before a post fails.
- **The platform's real reason for a refused login:** Meta's error code and reason (password changed, login expired, security checkpoint, app removed, …) replace "the platform rejected the login" in *Send test post*, *Check connection*, the disconnect email and *Logs*.
- **Login expiry in the channel menu:** *Login renews automatically*, *Login expires on <date>* (red within 7 days) or *Login has no end date*.
- **Several pages at once:** the Facebook, Instagram and LinkedIn Page pickers take more than one page; each becomes its own channel in one login.
- **Move / add to group** lists the existing clients with *+ New client…*; a name that matches an existing client joins it instead of creating a duplicate, and deleted clients are no longer re-attached.
- **MCP connector:** `integrationList` and `postsList` answer in the format the current connector expects (`reconnectSuggested`, nullable `note` and `integrationPicture`), which fixes "format this connection does not know".
- **Docs (YouTube):** uploads from an unverified Google project are no longer forced to private (Google, 2 November 2026); YouTube *Posts* tab posts can't be published yet, because Google's new `posts` API is limited to a pilot until 2027 and has no polls or quizzes; QueueUp doesn't send the paid-product-placement declaration Google stopped defaulting on 16 November 2026.
- **Setup check** (Settings → System, admins): which platforms have their server keys, the missing variable names and the callback URL each platform needs. Platforms without keys are hidden from *Add channel* (admins see them greyed out) and can't be connected; reconnecting an existing channel always works.
- **Instagram without a Facebook Page:** shown as its own option, with the Meta setup in the docs.
- **Connect flow:** a connect left in the page picker without saving is removed (on cancel, or after an hour); the pickers mark accounts that are already connected and offer *Reconnect*; X tokens saved as `token:o2` by an older patch are read as OAuth 2.0.
- **Channels:** client boxes are tinted with the client's colour, with a deeper name row; YouTube uses the same small badge as other platforms.
- **Logs:** "AI is not configured" answers are no longer recorded as errors.
- **Updates:** *Update now* shows its progress: the current step, the elapsed time and a bar based on the last update's duration. Reloading the page keeps following it. Updates are faster: unchanged dependencies are no longer downloaded again, and the container no longer downloads the Prisma CLI each time it starts.
- **404 page:** unknown addresses show a QueueUp page with a way back, in your theme.
- **Delete confirmations** are red, so destructive actions stand out.
- **Agents / Dev tab:** the CLI steps point the CLI at your QueueUp server (`POSTIZ_API_URL`) with your API key.
- **Public post previews** no longer show how the post was created.
- **Instagram without a Facebook Page:** keeps Instagram Login by default. Meta's docs show it still works for new apps; "Invalid platform app" means `INSTAGRAM_APP_ID` held the Facebook App ID instead of the Instagram App ID (see docs/QUEUEUP.md 4.1). Setting `INSTAGRAM_CONFIG_ID` switches the tile to Meta's Unified Login (log in with Instagram or Facebook, a business system-user token, publishing through `graph.facebook.com`), with `prompt=login` so the Instagram option always shows. Channels keep the login they were connected with. Not tried against a live Meta app yet.
- **Setup check:** Google My Business shows *Needs extra setup* with the steps (its own callback in the Google OAuth client, Business Profile API approval) instead of *Ready*. The two TikTok platforms are named *TikTok (personal)* and *TikTok Business*. A new *Credits, rate limits and quotas* section shows the X API credit balance, the Meta app's hourly rate-limit use and YouTube uploads in the last 24 hours against Google's default of 100 uploads a day.
- **Login expiry warnings:** every day, QueueUp warns admins (email and in-app notification, one per client) about channels whose login expires within 7 days and can't renew itself (for example LinkedIn), with a link to reconnect. Each login is warned once. Disconnected channels aren't repeated here: they are already reported when they disconnect.
- **Send test post** in each channel's menu: publishes a short "QueueUp test post — please ignore" (optionally with an image) to check the channel really publishes, then deletes it where the platform allows it (X, Facebook Pages, LinkedIn, Bluesky, Mastodon, Telegram). Elsewhere (Instagram, Threads, …) it stays up and you get its link. Nothing is added to the calendar. The post is checked like a real one first; platforms that need settings for every post (a Discord channel, a Pinterest board, a YouTube video) say so instead of publishing, and Instagram needs an image.
- **Client reports:** a *Report* button in the calendar toolbar makes a monthly report per client (or for all channels): every post with date, channel, status, text and link, plus totals per channel. Download it as CSV, or open a printable page and save it as PDF. Reach and engagement stay in Analytics.
- **Add channel** starts with a *Client* picker (defaults to the calendar's client filter): the new channel joins that client once connected, including platforms with a page or account picker. Reconnects and existing channels keep their client.
- **Create post** starts with the client: pick one (or *All clients*) and only its channels are offered. An *Add location* button opens the channel settings at the Location field when a selected channel supports it (Facebook, Instagram, TikTok).
- **Channels panel:** channels no longer have their own background inside a client box; client boxes have more padding and more space between them.
- **Billing can be switched off** with `DISABLE_BILLING=true`, even when Stripe keys are set: no billing pages, menu item, upgrade or trial prompts, every feature unlocked, and the Stripe routes answer 404. Self-hosted installs no longer get "not available in trial mode" or "upgrade" errors for AI video and clipping.
- **Sentry** stays off unless you set your own `NEXT_PUBLIC_SENTRY_DSN` (checked: nothing was sent before either).
- **Branding:** the remaining English texts are renamed (FAQ, MCP server name in the client configurations, user agents, browser extension).
- **Tests:** unit tests (`pnpm test:unit`, run on every push) cover each platform's login link and callback address, the Setup check's missing-key logic and quotas, old X `:o2` tokens and the cleanup of abandoned connects.

## 0.1.0 (2026-12-07)

The first QueueUp release, AGPL-3.0.

### Channels and publishing

- **X:** OAuth 2.0 with PKCE (`X_CLIENT_ID`), token refresh and a clear "out of API credits" message. Old OAuth 1.0a connections keep working.
- **LinkedIn:** profiles and company Pages can use separate apps (`LINKEDIN_PAGE_CLIENT_ID`). Hashtags post as real, clickable hashtags.
- **Instagram and Facebook:**
  - location tags and people tags;
  - hashtags can go to the first comment;
  - the 30-hashtag and 20-mention limits are checked when a post is scheduled, not when it fails;
  - fewer Graph API calls when connecting.
- **Hashtag groups:** saved per client, with one-click insert in the editor and a live counter.
- **Invite client:** a shareable link lets a client connect their own channels without sharing a password.

### Workflow

- **Client review links:**
  - share a link to a client's upcoming posts from the calendar, or from a client folder in the channel list;
  - the client approves each post, or asks for changes with a comment, without an account;
  - a green or amber badge shows the decision on the calendar card. The badge turns dashed if the post was edited after the decision;
  - links expire and can be revoked.
- **CSV import and export:**
  - download a template;
  - upload a file to schedule many posts at once. A review step checks every row against the same rules as the editor, then the good rows are created;
  - export the posts on screen to a CSV.
- **Search and shortcuts:**
  - Ctrl/⌘ K opens a command palette for actions, pages, clients and channels;
  - the calendar has keyboard shortcuts: C new post, T today, arrow keys previous/next, D/W/M/L views, / channel search, ? help.
- **Status filter:** show only scheduled, draft, published or failed posts. A red badge counts failed posts and opens them in one click.

### Workspace

- **Client folders:**
  - colour-coded, each in its own box in the channel list;
  - a channel search;
  - one click shows only that client's posts on the calendar.
- **Logs:** an activity log and an error log for admins. You can search, filter, resolve and download entries.
- **Legal pages:** a privacy policy, terms of service and data-deletion page at `/legal/*`. Their details can come from `LEGAL_*` environment variables.
- **Updates:** Settings → Updates checks GitHub for new releases and updates the server through Watchtower.

### Design and speed

- **New design:**
  - navigation is a narrow icon rail;
  - new buttons, forms, calendar, analytics, settings and sign-in pages;
  - Mix (default), Light and Dark themes. Dark uses deep navy, not pure black.
- **Settings:** grouped into Account, Workspace, Automation, Connections and System.
- **English only:** the language picker and the other locales are gone.
- **Faster calendar:**
  - about 40% less JavaScript before the calendar shows;
  - the post editor and other dialogs load when they are first opened;
  - no profiling headers.
