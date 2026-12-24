# QueueUp setup notes

This covers the environment variables, the setup of each platform, and how to move an existing deployment over.

## 1. Moving an existing deployment to QueueUp

QueueUp has X OAuth 2.0 and LinkedIn Page support in its source code. If your deployment works around these with startup patches (a custom compose `command:` that edits files with `sed`, a mounted patch volume, a helper container), those can go away.

1. Get the image. Pushing to `main` or a `v*` tag runs `.github/workflows/build-image.yml`, which publishes `ghcr.io/<owner>/queueup` (`:edge` from `main`, `:latest` and `:vX.Y.Z` from tags). You can also run it by hand from the Actions tab (workflow_dispatch). If your fork or its package is private, run `docker login ghcr.io` on the server with a GitHub token that has `read:packages`.
2. Back up the database: `docker exec <postgres container> pg_dump -U <user> <db> > backup.sql`.
3. In your compose file:
   - set `image:` to the QueueUp image: `ghcr.io/<owner>/queueup:edge` follows the latest commit on `main`, `:latest` follows stable releases (see section 8);
   - **remove any custom `command:` block** and patch volumes that only existed to fix X or LinkedIn;
   - add the variables in section 2;
   - keep the service, volume and database names as they are, so the data stays where it is.
4. Redeploy. On start the container runs `prisma db push`, which adds QueueUp's new tables. Nothing existing changes.
5. Check:
   - the login page shows QueueUp;
   - X and LinkedIn channels still show as connected;
   - messages printed by the old patches are gone from the logs.

## 2. New environment variables

| Variable | Needed for | Notes |
|---|---|---|
| `X_CLIENT_ID` | X OAuth 2.0 | From the X developer portal: *User authentication settings → OAuth 2.0*, Type "Web App". Callback: `<FRONTEND_URL>/integrations/social/x`. When set, new X connections use OAuth 2.0 |
| `X_CLIENT_SECRET` | X OAuth 2.0 | Confidential clients only |
| `LINKEDIN_PAGE_CLIENT_ID` / `LINKEDIN_PAGE_CLIENT_SECRET` | LinkedIn company Pages | A second LinkedIn app with only the *Community Management API* product. Redirect URL: `<FRONTEND_URL>/integrations/social/linkedin-page`. Required to connect a Page: without them *LinkedIn Page* is hidden from *Add channel* (the personal app can't be granted the organization scopes, so LinkedIn would refuse the login). Pages connected through `LINKEDIN_CLIENT_ID` before keep refreshing with it while these are unset |
| `INSTAGRAM_APP_ID` / `INSTAGRAM_APP_SECRET` | Instagram without a Facebook Page | The **Instagram** App ID and secret of the Meta app (*API setup with Instagram login → Business login settings*), not its Facebook App ID. See section 4.1 |
| `INSTAGRAM_CONFIG_ID` | Optional | Switches Instagram without a Facebook Page to Meta's Unified Login: the ID of its configuration. Then needs `FACEBOOK_APP_ID` / `FACEBOOK_APP_SECRET` instead. See section 4.1 |
| `LINKEDIN_PERSONAL_ORG_SCOPES` | Optional | `true` brings back the old behaviour (personal app also asks for organization scopes). Leave it unset |
| `LINKEDIN_PAGE_DAILY_CALLS` | Optional | The daily API call limit of the Page app, for Setup check. Unset: 500 per app and 100 per login (Development tier). Set the app's own limit (LinkedIn Developer portal → Analytics) after the Standard tier is approved |
| `CHROMIUM_PATH` | Optional | The browser that turns AI designs into images. The Docker image has one (`/usr/bin/chromium-headless-shell`), set it only without Docker |

The single sign-on variables are named `QUEUEUP_GENERIC_OAUTH`, `QUEUEUP_OAUTH_*` and `NEXT_PUBLIC_QUEUEUP_OAUTH_*`, and the API headers `x-queueup-org` and `x-queueup-include-deleted`. The names from before the rename still work.

`X_API_KEY` / `X_API_SECRET` and `LINKEDIN_CLIENT_ID` / `LINKEDIN_CLIENT_SECRET` keep their old meaning.

Every platform's keys and callback URL are listed in section 13, and *Settings → Setup check* shows which ones this server has.

## 3. Per-platform notes

### X
- New connections use OAuth 2.0 when `X_CLIENT_ID` is set. Scopes: `tweet.read tweet.write users.read like.read media.write offline.access`. Tokens last 2 hours and are refreshed automatically.
- Channels connected under OAuth 1.0a keep working. Reconnect an X channel once to move it to OAuth 2.0.
- X's pay-per-use API still needs credits. With $0 the post now fails with "X API credits are exhausted, add credits in the X developer console" instead of a generic error.

### LinkedIn
- The personal profile app asks only for `openid profile w_member_social`. Products: *Sign In with LinkedIn using OpenID Connect* and *Share on LinkedIn*.
- Company Pages (Twani included) need the second app described above. Apply for the Community Management API on it, then connect the Page from *Add channel → LinkedIn Page*.
- Hashtags now publish as real LinkedIn hashtags.
- LinkedIn tokens still last about 2 months. If the app gets programmatic refresh tokens, QueueUp refreshes them by itself; otherwise the channel is flagged for reconnect as before.

### Instagram and Facebook
See section 4. For Instagram accounts that have no Facebook Page, see section 4.1.

### Hashtag groups
- Go to *Post tools → Hashtag groups* and create named sets, up to 30 hashtags each. A group can belong to one client or to all clients.
- In the post editor, the **# Hashtags** button inserts a group and skips any hashtags already in the post. *Save as a group* there saves the hashtags of the open post as a new group. The editor only lists groups for the client whose channels are selected.
- A counter next to the character count shows how many hashtags the post has, and turns red above 30 (Instagram's limit).

## 4. Meta: Instagram and Facebook

New options in the post's Instagram and Facebook settings panels. None of them apply to stories.

- **Location.** Click *Add location* and search for a place. Search uses Meta's `pages/search`, which only returns results once the app has the *Page Public Metadata Access* feature. Until then, type the numeric Facebook Page ID of the place and choose *Use Page ID*.
  - Instagram sends it as `location_id`: on a single photo or Reel, or on the parent of a carousel.
  - Facebook sends it as `place` on text, link and photo posts.
- **Tag people** (Instagram). Up to 20 usernames, tagged in the centre of the photo. Applies to a single photo or the first photo of a carousel; Reels aren't supported.
- **Move hashtags to the first comment** (Instagram). Hashtag-only lines and the hashtags at the end of the caption are removed from the caption and posted as the first comment right after publishing. Hashtags inside a sentence stay where they are.
- **Caption limits** (Instagram). The panel warns live above 30 hashtags or 20 @mentions, and publishing is stopped with a clear error before anything is sent to Instagram.
- **Fewer Graph API calls when connecting.** Pages, their Instagram accounts and business portfolios are now listed in one expanded request instead of one per portfolio or account, which keeps connects under Meta's hourly app limit. If Meta refuses the expanded request, QueueUp falls back to the old calls.

Not tested against Meta yet (no test post has been published). Before using these for clients, publish one post with a location and one with "hashtags to first comment" on a low-risk account.

### 4.1 Instagram without a Facebook Page

*Add channel* has two Instagram tiles:

- **Instagram (Facebook Business)**: the Instagram account is linked to a Facebook Page, and the person logs in with Facebook. Uses `FACEBOOK_APP_ID` / `FACEBOOK_APP_SECRET`.
- **Instagram (without Facebook Page)**: no Facebook Page is needed. The account must be a professional account (Business or Creator); personal accounts can't be published to through Meta's API. Switching is free in the Instagram app: *Settings → Account type and tools → Switch to professional account*.

Meta offers two logins for accounts without a Page, and both are current (Meta's *Instagram Platform* docs, checked December 2026). QueueUp uses one of them for the whole server:

| | Instagram Login (default) | Unified Login (when `INSTAGRAM_CONFIG_ID` is set) |
|---|---|---|
| Client logs in with | Instagram | Instagram or Facebook |
| Keys | `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET` | `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET`, `INSTAGRAM_CONFIG_ID` |
| Client needs a business portfolio | No | Yes (they pick it in Meta's dialog) |
| Token | Instagram user token, 60 days, QueueUp renews it | Business system-user token, expiry set in the configuration |
| Picks the account | It is the account that logged in | From the accounts shared in Meta's dialog |
| Automations (comment replies, messages) | Yes | Not yet |

**Instagram Login is the simpler choice.** "Invalid platform app" means the login link carried the wrong app ID: this login needs the **Instagram App ID**, which is a different number from the Facebook App ID of the same Meta app.

Instagram Login setup (developers.facebook.com, the same Meta app as Facebook):

1. *Your app → Use cases → Manage messaging & content on Instagram → Customize → API setup with Instagram login* (or *Instagram → API setup with Instagram login*).
2. Section *3. Set up Instagram business login → Business login settings*:
   - copy **Instagram App ID** into `INSTAGRAM_APP_ID` and **Instagram App Secret** into `INSTAGRAM_APP_SECRET` (not the Facebook App ID and secret from *App settings → Basic*);
   - under **OAuth redirect URIs**, add `<FRONTEND_URL>/integrations/social/instagram-standalone`, exactly, with `https`. Meta may add a trailing slash: check that it matches.
3. Permissions: `instagram_business_basic`, `instagram_business_content_publish`, `instagram_business_manage_comments` and `instagram_business_manage_insights` (and `instagram_business_manage_messages` for automations).
4. While the app is in Development mode, only accounts added under *Generate access tokens → Add account* (Instagram testers, who accept the invitation in Instagram: *Settings → Website permissions → Apps and websites → Tester invites*) can log in. To let any client connect, the app needs Business Verification, Advanced Access for those permissions in App Review, and Live mode (section 6).
5. Leave `INSTAGRAM_CONFIG_ID` empty, restart QueueUp, and check *Settings → Setup check*.

Unified Login setup (only if you want clients to be able to log in with Facebook too, or need Meta's newer features):

1. The Meta app must be owned by a business portfolio, and use *Facebook Login for Business* (new business apps do).
2. *Use cases → Manage messaging & content on Instagram → Customize → API setup with Unified login → Configure your app → Create new configuration*. The default configuration asks for an Instagram account and an optional ad account, with `instagram_basic` and `instagram_manage_messages` (required) plus `instagram_manage_comments`, `instagram_content_publish`, `ads_management` and `ads_read`. Add `instagram_manage_insights` for analytics. You can also pick an existing configuration that has the **Instagram Login Compatible** label.
3. Under **Redirect URL**, enter `<FRONTEND_URL>/integrations/social/instagram-standalone` and save.
4. Copy the configuration ID into `INSTAGRAM_CONFIG_ID` and restart. The login link adds `prompt=login`, so a client already logged in to Facebook still gets the Instagram option.
5. Clients pick a business portfolio and the Instagram accounts to share; QueueUp then lists those accounts to pick from. The same App Review and Live mode rules apply as above.

Channels keep the login they were connected with: tokens that start with `IG` go to `graph.instagram.com`, Unified Login ones to `graph.facebook.com`. A channel connected with Instagram Login moves to Unified Login if it is reconnected while `INSTAGRAM_CONFIG_ID` is set.

Without the keys of the active login, the tile is hidden (an instance admin sees it greyed out with the missing names), instead of sending people to a Meta error page.

Not tried against a live Meta app yet: use *Send test post* on a channel after connecting it.

## 5. Invite links: connecting client channels without their passwords

Clients connect their own accounts. Nobody has to share a password or get on a call.

1. Go to *Add channel* and click **Invite client** on a platform tile. The link button next to *Add channel* opens the same list.
2. Pick the client (or "No client") and how long the link stays valid (1, 3, 7 or 14 days), then click *Create link*.
3. Copy the link or send it straight from the dialog with **WhatsApp** or **Email**.
4. The client opens it and sees "<your workspace> is asking to schedule posts on your Instagram account". The page lists what this allows and what it doesn't, including that we never see their password. They click *Continue with Instagram*, log in on Instagram's own page and allow access.
5. The channel appears in QueueUp under that client. For Facebook, Instagram and LinkedIn Pages the client picks the Page during the flow, and the client assignment follows the Page they pick.

Notes:
- Links can be reused until they expire. Anyone who has a link can connect an account to your workspace, so send them only to the client.
- A Meta app in Development mode only accepts people who have a role on the app, so clients' Facebook and Instagram logins fail until the app is Live (section 6). X, LinkedIn and YouTube invite links work now, within each platform's own app limits.
- Typing a client's username and password into QueueUp isn't supported, and won't be. Meta, X, LinkedIn and Google forbid it, their APIs only accept OAuth tokens, and server-side password logins trigger security checks that can lock the client's account.

## 6. What still can't be fixed in code

- **Meta app in Development mode.** Only people with a role on the app can authorise it. To let clients connect through invite links, take the Meta app through App Review and Business Verification and switch it to Live.
- **Personal Instagram accounts.** Meta's API only publishes to professional (Business or Creator) accounts.
- **Instagram accounts without a Facebook Page (Twani Aesthetics, Apex Development, Apex Properties).** They can't connect yet. QueueUp supports them (section 4.1), but the server needs the Instagram App ID and secret (or a Unified Login configuration), and the Meta app needs these accounts added as Instagram testers while it is in Development mode, or Business Verification, App Review and Live mode. Until then, linking each account to a Facebook Page and using *Instagram (Facebook Business)* is the only way.
- **YouTube quota and the unverified Google app.** The default quota is 100 uploads a day for the Google Cloud project (uploads have their own bucket; other calls share 10,000 units). Since 2 November 2026, videos uploaded from an unverified Google project are no longer forced to private: they get the visibility picked in the post. Verification is still worth doing, because clients see a "Google hasn't verified this app" warning when they log in and an unverified app is limited to 100 users. Request app verification, and more quota if needed, in Google Cloud (project seo-dn).
- **YouTube posts (the channel's *Posts* tab).** QueueUp can't publish text, image, poll or quiz posts to YouTube. Google removed the old API method in 2020. The new `posts` API (16 November 2026) only accepts text and image posts, and only from Google Cloud projects picked for its pilot, with no way to apply; Google plans to open it to everyone in 2027. Polls and quizzes aren't in it at all. QueueUp will add text and image posts once the API is open.
- **YouTube paid product placement.** Since 16 November 2026, a video is only declared free of paid product placement when the upload says so, and QueueUp doesn't send that declaration. Declare paid placement, or its absence, for each video in YouTube Studio (*Details → Paid promotion*).
- **Passwords.** QueueUp never asks for a client's social media password. Platforms forbid it, and their APIs only accept the "log in and allow" flow (OAuth).

## 7. Logs

Admins (workspace ADMIN or SUPERADMIN) get **Logs** in the side menu.

- **Activity Log**: sign-ins, posts scheduled, edited or deleted, channels connected, settings changed, API calls. Request bodies are never stored, only what happened and who did it.
- **Error Logs**: errors from the browser (crashes, failed requests), the API, background workers, the database and the social platforms (a post that failed to publish). The same error is grouped into one row with a count. Select rows to mark them resolved, reopen or delete them, or download them as a .txt file.
- **Retention**: activity and errors are kept 90 days by default. Change it in Settings → Storage & clean-up (7 to 365 days). Old rows are removed every hour.
- The same page has the period after which the files of creatives are deleted (90 days by default).
- **Deleted media**: a file deleted in Media leaves the library at once and is removed from the storage 30 days later, together with files deleted before this existed. A file that a post, a creative or anything else still uses is kept.
- The instance admin (a user with the super-admin flag) also sees system errors that don't belong to a workspace, and can switch to *All workspaces*.

## 8. Updates

*Settings → Updates* shows the version QueueUp runs, the latest one on GitHub and what changed in between, and installs it with one click.

### Who can use it

The instance admin: a user with `isSuperAdmin` (the "admin" of the admin pages). An instance that has no such user is managed by the super admin of its oldest organization, the account that installed it. Everyone else gets a 403 and the section says that only the instance admin can manage updates. These settings belong to the whole instance, not to an organization.

### What is compared

- Every image built by `.github/workflows/build-image.yml` carries `QUEUEUP_COMMIT` (the commit), `QUEUEUP_VERSION` (the branch or tag) and `QUEUEUP_BUILT_AT`. A local build has none of them and shows "development".
- **Latest commit** (default, branch `main`): compares the running commit with the head of the branch and lists up to 20 of the commits in between.
- **Latest release**: compares it with the newest GitHub release, optionally including pre-releases.
- It also shows whether the image of that commit is built yet (the workflow run of that commit) and links to the run. GitHub answers are cached for 10 minutes; *Check now* asks GitHub again.

### Image tags

Watchtower installs the newer image **of the tag the container already runs**, so the `image:` in `docker-compose.yaml` must match what is tracked:

| Tracking | Image |
|---|---|
| Latest commit on `main` | `ghcr.io/narendersinghh/queueup:edge` |
| Latest commit on another branch | `ghcr.io/narendersinghh/queueup:<branch>` (`/` becomes `-`), built with *Build image* or by hand from the Actions tab |
| Latest release | `ghcr.io/narendersinghh/queueup:latest` (stable `vX.Y.Z` tags only) |
| Latest release, with pre-releases | `ghcr.io/narendersinghh/queueup:next` (every `v*` tag) |

Every image is also tagged with its ref (`main`, `v1.2.0`) and `sha-<commit>`, to go back to a known version.

### One-click updates with Watchtower

A container cannot replace itself, so *Update now* asks [Watchtower](https://containrrr.dev/watchtower/) in HTTP API mode to pull the newer image and recreate the QueueUp container. Without Watchtower, *Update now* shows the commands to run by hand: `docker compose pull && docker compose up -d`.

1. Create a token: `openssl rand -hex 32`, and put it in a `.env` file next to `docker-compose.yaml`: `WATCHTOWER_TOKEN=<token>`.
2. The app service (`postiz`) already has `WATCHTOWER_URL: 'http://watchtower:8080'`, `WATCHTOWER_TOKEN: '${WATCHTOWER_TOKEN:-}'` and the label `com.centurylinklabs.watchtower.enable: 'true'`. In an older compose file, add the three.
3. Start it: `docker compose --profile updater up -d`. The `watchtower` service runs with `--label-enable --http-api-update --cleanup`: it only touches containers with the label, it only updates when QueueUp asks (no periodic polling) and it removes the old image.
4. Private package: Watchtower needs the registry login. Run `docker login ghcr.io` on the server (a token with `read:packages`) and uncomment the `/root/.docker/config.json:/config.json:ro` volume of the watchtower service.
5. Open *Settings → Updates* and click *Update now*. The page shows the steps (downloading, restarting, starting the new version), the elapsed time and a bar based on how long the last update took, then reloads by itself. QueueUp keeps running while the image downloads and is down for about a minute while it restarts. You can leave the page or reload it: the update continues on the server and the page picks it up again. If Watchtower finishes without replacing QueueUp, or nothing happens within 20 minutes, check `docker logs watchtower`.

The image installs its dependencies in a layer of their own, so an update downloads only what changed when the dependencies did not, and the container no longer downloads the Prisma CLI each time it starts.

Watchtower runs `containrrr/watchtower:1.7.1` with `DOCKER_API_VERSION=1.44` (Docker Engine 25 and newer refuse its default). On an older engine, lower it.

| Variable | Where | Notes |
|---|---|---|
| `WATCHTOWER_URL` | app | `http://watchtower:8080`. Both must be set for one-click updates |
| `WATCHTOWER_TOKEN` | app | The same value as `WATCHTOWER_HTTP_API_TOKEN` of the watchtower service |
| `WATCHTOWER_HTTP_API_TOKEN` | watchtower | Watchtower does not start its API without it |
| `QUEUEUP_COMMIT` / `QUEUEUP_VERSION` / `QUEUEUP_BUILT_AT` | image | Set by the build workflow, don't set them by hand |

### Private repository and building images

Under *Advanced* (closed by default): the repository (`narendersinghh/QueueUp` by default), the branch or releases to track, a GitHub token and automatic checks.

- The token is only needed for a private repository, or to raise GitHub's limit from 60 to 5,000 requests an hour. Use a fine-grained token limited to this repository with **Contents: Read** and **Actions: Read** (add **Actions: Read and write** for *Build image*). It is stored encrypted (with `ENCRYPTION_PROVIDER` when it is set, otherwise with `JWT_SECRET`) and never sent back to the browser.
- *Build image* starts the build workflow (`workflow_dispatch`) on the tracked branch or release tag, for when the latest commit has no image yet.
- Errors from GitHub are explained in the card: 404 means the repository, branch or release doesn't exist, or it is private and there is no token; 401 means the token is wrong or expired; 403 means the rate limit was reached or the token has no access.

### Security notes

- Watchtower has the Docker socket, which is root on the server. Its API is only on the internal `postiz-network`; don't publish port 8080, and keep the token secret.
- `--label-enable` keeps it away from the database, Redis and Temporal: only containers with the label are updated, and only when the instance admin clicks *Update now*.
- An update installs whatever the tracked tag points to. Anyone who can push to `main` (or create a release) can ship code to this server, so protect the branch.
- Back up the database before updating to a version with database changes: the container runs `prisma db push` on start.

## 9. Legal pages

Meta, X and LinkedIn ask for a privacy policy, terms of service and a data-deletion URL before they approve an app. QueueUp publishes all three itself:

| Page | URL |
|---|---|
| Privacy policy | `https://<your domain>/legal/privacy` |
| Terms of service | `https://<your domain>/legal/terms` |
| Data deletion | `https://<your domain>/legal/data-deletion` |

The pages are public (no login) and linked from the login screen. The instance admin fills in the company name, contact email, website, address and effective date under **Settings → Legal pages**; until then the values of `LEGAL_COMPANY_NAME`, `LEGAL_CONTACT_EMAIL`, `LEGAL_ADDRESS`, `LEGAL_WEBSITE` and `LEGAL_EFFECTIVE_DATE` (YYYY-MM-DD) in the compose file are used, and without those the company name falls back to the domain. A value saved in Settings always wins over the compose file. Each page has a built-in template that covers Meta, X, LinkedIn and Google/YouTube (including Google's Limited Use rules), and can be replaced with your own text (`## ` for headings, `- ` for list items, up to 20,000 characters a page).

Where to paste them:

- **Meta** (developers.facebook.com → your app → App settings → Basic): Privacy Policy URL, Terms of Service URL, and User data deletion → *Data deletion instructions URL*.
- **X** (developer.x.com → your app → User authentication settings): Terms of service and Privacy policy.
- **LinkedIn** (linkedin.com/developers → your app → Settings): Privacy policy URL.

The templates are a starting point, not legal advice: read them and change what doesn't match how you run your instance.

## 10. Client review links

**Share for review** (next to the calendar filters, or the share button on a client folder) creates a link to that client's scheduled and draft posts in a date range. Send it to the client: they see each post as it will go out and click **Approve** or **Request changes** (a comment is required). No account is needed.

- The calendar card shows a green badge for approved and an amber one for changes requested, with the comment in the tooltip. If the post is edited after the decision, the badge turns dashed so you know to ask again.
- A link only shows posts of the client it was made for (or every channel, if made without a client), in its date range, and stops working when it expires or is revoked. Revoke links under **Share for review → Links**.
- The page shows the post text, media, channel names and pictures. It does not show tokens or internal ids.
- Every link created or revoked, and every client decision, is in the activity log.

### Approval page for creatives

Creatives have a page of their own for the client, before anything is scheduled. Open a creative and click **Send to client**: designers and content creators can do this as soon as it is in review, managers also after they approved it. It is on the client's page right away. Managers also get the link, to copy or to share by WhatsApp or email; designers and content creators don't, because whoever has the link can answer for the client. **Each client has one link for all their creatives and it stays the same:** they can keep it and open it anytime to see what is new. No account is needed.

1. The page shows each creative as a small preview of the post on its channel (Instagram, Facebook, LinkedIn, X, TikTok and so on). The client can switch between the channels and click an image to see it larger.
2. The client clicks **Approve**, or **Ask for changes** and says what should change. In the large image they can also click a spot to leave the note there.
3. When they approve, the creative is approved and a manager can schedule it. Changes go back to the designer with the note. A new version is hidden from the client until someone sends it or a manager approves it.
4. Managers and the people who made it are notified. The board shows what waits for the client and what the client approved, and the timeline has the name the client typed.

A manager can decide without waiting for the client. The page shows the title, caption, files, planned date and channel names of that client only, never the brief, the notes of the team or earlier versions. Managers also find the link in **Creatives → Clients → Approval link**, where **Turn off** closes it at once; a new link has another address. Only managers can turn it off or on again, schedule or post.

## 11. CSV import and export

**Import CSV** (under Create Post) schedules many posts at once.

1. Download the template. Columns: `date` (YYYY-MM-DD), `time` (HH:mm, your timezone), `channels` (channel names or ids separated by `|`; write `platform:name` if two channels share a name), `client` (a client name posts on all of that client's channels, instead of or as well as `channels`), `text`, `media_urls` (https URLs separated by `|`), `first_comment`, `status` (`schedule`, the default, or `draft`).
2. Upload the file. Commas, semicolons and tabs are all accepted, and so are quoted cells with line breaks.
3. Review: every row is checked in the browser and then by the server with the same rules as the editor (length limits, media rules, required settings). Rows with errors are skipped.
4. Import. Media is downloaded from each URL once. When the import finishes, you can download the failed rows as a CSV, fix them and import them again.

Posts that need channel settings (a YouTube title, a Pinterest board) can't be completed from a CSV: create those in the editor. **Export CSV** downloads the posts the calendar shows, in the same columns.

## 12. Search and keyboard shortcuts

Ctrl K (⌘ K on a Mac) opens the command palette anywhere: create a post, add a channel, jump to a page, a settings section, a client or a channel, or switch the theme.

On the calendar: `C` new post, `T` today, `←`/`→` (or `K`/`J`) previous/next, `D` `W` `M` `L` day, week, month and list view, `/` channel search, `?` all shortcuts. Shortcuts are ignored while you type or when a dialog is open.

The status filter next to the client filter shows only scheduled, draft, published or failed posts. The red badge next to the date counts the failed posts in the visible range and opens them.

## 13. Platform keys and callback URLs

### Setup check

*Settings → Setup check* (instance admin only, like *Updates* and *Legal pages*) lists every platform with:

- the environment variables it needs, each marked set or missing. Only the names are shown, never the values;
- the callback URL to paste in the platform's developer console, with a copy button;
- *Missing keys*, *Ready*, *Needs extra setup* (the keys are set but the platform needs more, listed as steps: Google My Business), *No server keys needed* (people connect with their own API key, instance URL, wallet or the browser extension) or *Not checked* (the platform doesn't declare its keys: use the table below), and whether it is hidden with `HIDDEN_PROVIDERS`.

A platform with a missing key can't be connected: *Add channel*, invite links and the MCP *Connect Channel* tool leave it out, and asking for its login URL (dashboard, public API or a connect link) answers `400` ("not set up on this server yet, ask the instance admin"; the variable names are only shown here), instead of sending the person to the platform with `client_id=undefined`. Channels already connected keep working and can always be reconnected: a reconnect is never refused, so a LinkedIn Page connected through `LINKEDIN_CLIENT_ID` before still reconnects with it. Instance admins still see it in *Add channel*, greyed out with *Not set up*; hovering shows the missing variables and clicking opens the Setup check. Add the variables to the server's environment (compose file or `.env`) and restart QueueUp.

### Credits, rate limits and quotas

Under the platform list, Setup check asks the platforms what this server's apps have left, with the server keys, each time the page opens:

- **X:** the API credit balance of the developer account (`GET /2/usage/credits`, pay-per-use plans), read with `X_BEARER_TOKEN` if set, an app token made from `X_API_KEY` / `X_API_SECRET`, or else (only `X_CLIENT_ID` set) the OAuth 2.0 login of a connected X channel, renewed first when it has expired. X only documents that it returns *the payer's* balance, so with a channel's login compare the amount once with console.x.com, and set `X_BEARER_TOKEN` if it differs. To get `X_BEARER_TOKEN`: console.x.com → your app → *Keys and tokens* → generate the Bearer Token. The balance is also read once a day, and every hour while it is low. The instance admins get an email and a notification when it falls below the limit next to it ($5 unless changed) and again at $0; at $0 posting fails until credits are added in the X Developer Console, and the post editor asks before it schedules a post to X.
- **Meta:** the Facebook app's rate-limit use of the last hour (the `X-App-Usage` header: calls, CPU and time, the highest is shown), which covers calls made with user and app tokens. Meta throttles them at 100%. Posting with Page and Instagram tokens is limited per Page or account instead (Meta's *Business Use Case* limits, and about 100 posts a day per Instagram account), which this doesn't show. Meta only sends the header once the app makes enough calls, so 0% is normal on a quiet server.
- **YouTube:** Google doesn't report the quota left, so QueueUp counts the videos sent to YouTube (published or failed) in the last 24 hours against the default of 100 uploads a day (uploads have their own quota bucket since Google's change; it resets at midnight Pacific time).

A platform that doesn't answer shows *Unavailable* with the reason.

### Callback URLs

Every OAuth platform sends the person back to `<FRONTEND_URL>/integrations/social/<identifier>`. Register it exactly (scheme, host, path, no trailing slash unless shown) in the platform's developer console, where it is called *Callback URL*, *Redirect URI* or *OAuth redirect URI*. `FRONTEND_URL` is the address people open QueueUp at, e.g. `https://app.example.com`.

| Add channel tile | Environment variables | Callback URL |
|---|---|---|
| X | `X_CLIENT_ID` (+ `X_CLIENT_SECRET` for a confidential client) for OAuth 2.0, or `X_API_KEY` + `X_API_SECRET` for OAuth 1.0a | `<FRONTEND_URL>/integrations/social/x` (`X_URL` replaces `FRONTEND_URL` when set) |
| LinkedIn | `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET` | `<FRONTEND_URL>/integrations/social/linkedin` |
| LinkedIn Page | `LINKEDIN_PAGE_CLIENT_ID`, `LINKEDIN_PAGE_CLIENT_SECRET` | `<FRONTEND_URL>/integrations/social/linkedin-page` |
| Facebook Page | `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET` | `<FRONTEND_URL>/integrations/social/facebook` |
| Instagram (Facebook Business) | `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET` | `<FRONTEND_URL>/integrations/social/instagram` |
| Instagram (without Facebook Page) | `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET` (or `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET`, `INSTAGRAM_CONFIG_ID` for Unified Login) | `<FRONTEND_URL>/integrations/social/instagram-standalone` |
| Threads | `THREADS_APP_ID`, `THREADS_APP_SECRET` | `<FRONTEND_URL>/integrations/social/threads` |
| YouTube | `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET` | `<FRONTEND_URL>/integrations/social/youtube` |
| Google My Business | `GOOGLE_GMB_CLIENT_ID`, `GOOGLE_GMB_CLIENT_SECRET` (falls back to the YouTube ones). Setup check shows *Needs extra setup*: the keys are not enough | `<FRONTEND_URL>/integrations/social/gmb`, added to the Google OAuth client's *Authorized redirect URIs* even when it is the YouTube client. Google must also approve the Business Profile API for the Cloud project (its quota is 0 until then) |
| TikTok Business | `TIKTOK_BUSINESS_CLIENT_ID`, `TIKTOK_BUSINESS_CLIENT_SECRET` | `<FRONTEND_URL>/integrations/social/tiktok-business/` (with the trailing slash, TikTok requires it for Business apps) |
| TikTok (personal) | `TIKTOK_CLIENT_ID`, `TIKTOK_CLIENT_SECRET` | `<FRONTEND_URL>/integrations/social/tiktok` |
| Pinterest | `PINTEREST_CLIENT_ID`, `PINTEREST_CLIENT_SECRET` | `<FRONTEND_URL>/integrations/social/pinterest` |
| Reddit | `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET` | `<FRONTEND_URL>/integrations/social/reddit` |
| Dribbble | `DRIBBBLE_CLIENT_ID`, `DRIBBBLE_CLIENT_SECRET` | `<FRONTEND_URL>/integrations/social/dribbble` |
| Discord | `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_BOT_TOKEN_ID` | `<FRONTEND_URL>/integrations/social/discord` |
| Slack | `SLACK_ID`, `SLACK_SECRET` | `<FRONTEND_URL>/integrations/social/slack` |
| Mastodon | `MASTODON_CLIENT_ID`, `MASTODON_CLIENT_SECRET` (`MASTODON_URL` optional, `https://mastodon.social` by default) | `<FRONTEND_URL>/integrations/social/mastodon` |
| Twitch | `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET` | `<FRONTEND_URL>/integrations/social/twitch` |
| Kick | `KICK_CLIENT_ID`, `KICK_SECRET` | `<FRONTEND_URL>/integrations/social/kick` |
| Tumblr | `TUMBLR_CLIENT_ID`, `TUMBLR_CLIENT_SECRET` | `<FRONTEND_URL>/integrations/social/tumblr` |
| VK | `VK_ID` | `<FRONTEND_URL>/integrations/social/vk` |
| Whop | `WHOP_CLIENT_ID` | `<FRONTEND_URL>/integrations/social/whop` |
| MeWe | `MEWE_APP_ID`, `MEWE_API_KEY` (`MEWE_HOST` optional) | `<FRONTEND_URL>/integrations/social/mewe` |
| Telegram | `TELEGRAM_TOKEN` (and `TELEGRAM_BOT_NAME` for the frontend) | None, people add the bot to their channel |
| Farcaster | `NEYNAR_CLIENT_ID`, `NEYNAR_SECRET_KEY` | None |
| Bluesky, Lemmy, Nostr, Medium, Dev.to, Hashnode, WordPress, ListMonk, Moltbook, Skool | None: people enter their own credentials or use the browser extension | None |

When `FRONTEND_URL` is not `https` (local development), Threads, TikTok (personal), TikTok Business, Slack, VK and Instagram (without Facebook Page) send `https://redirectmeto.com/<FRONTEND_URL>/integrations/social/<identifier>` instead, because those platforms only accept `https` redirects.

## 14. Agency tools

### Login expiry warnings

Every day the orchestrator looks for channels that will need a new login: the login expires within 7 days and the platform can't renew it on its own (for example LinkedIn apps without refresh tokens). Disconnected channels aren't included: QueueUp already sends an email and an in-app notification when a channel disconnects. Organization admins get one email and one in-app notification per client, listing each channel, its platform, client and expiry date, with a link to the calendar filtered to that client: open the channel's menu there and choose *Reconnect channel*. Each login is warned once (redis key per channel and expiry date). Needs `RUN_CRON` on the backend, `REDIS_URL` and an email provider; admins who turned off failure emails only get the in-app notification.

### Send test post

Each channel's menu has *Send test post*. It publishes "QueueUp test post — please ignore" with the time (and an image from the media library if you pick one) right away, without adding anything to the calendar, then deletes it where the platform allows it: X, Facebook Pages, LinkedIn and LinkedIn Pages, Bluesky, Mastodon and Telegram. On Instagram, Threads and the others the post stays up and the modal gives its link to delete it yourself. Use it to check Meta Development mode, location tags, first-comment hashtags or X credits before scheduling real posts. The test post is checked like a real post before it is sent: platforms that need settings for every post (a Discord channel, a Pinterest board, a YouTube video) are told to schedule a real post instead, and Instagram asks for an image. The option is greyed out for disabled channels, channels that need reconnecting and unfinished connects.

### Check connection and the daily connection check

*Check connection* in a channel's menu asks the platform about the account with the channel's login, without posting anything, so it is the way to check Instagram, which can't delete a test post. It answers *The login of this channel works* or the platform's reason. A refused login is renewed when the channel has a refresh token; otherwise the channel gets the red *reconnect* mark and its admins are told, the same as when a post fails. Platforms with a check: Facebook Pages, Instagram (both logins), LinkedIn, LinkedIn Pages, YouTube (1 quota unit), Threads and X. X charges about $0.01 for a check, so it only runs when someone clicks it.

Every day the orchestrator (`connectionCheckWorkflow`, with `RUN_CRON`) runs the same check on every live channel of those platforms except X, 50 at a time with a short pause between calls, so a dead login is flagged before a scheduled post fails on it. A platform that doesn't answer is not flagged: it is checked again the next day.

### Why a login was refused

When Meta refuses a login (error 190 or 102), the message names the reason from Meta's subcode (password changed, login expired, security checkpoint, app removed, account not confirmed, logged out, lost Page role) with Meta's own code and text, for example *The password of the account was changed (Meta error 190/460: …). Reconnect the channel.* It is shown in *Send test post* and *Check connection*, recorded in *Logs* (source *integration*, with Meta's response), and sent in the disconnect email. A security checkpoint (subcode 459) disconnects the channel straight away, because a new token can't get past it: log in on Facebook or Instagram first, then reconnect.

### Login expiry in the channel menu

The channel menu shows when its login ends: *Login renews automatically* (a refresh token, or a platform QueueUp refreshes in the background), *Login expires on <date>* (red within 7 days; reconnect before it) or *Login has no end date* (Facebook and Instagram Page logins only end when the password changes or access is removed, which *Check connection* catches).

### Picking several pages at once

The page pickers of Facebook, Instagram and LinkedIn Pages take several pages: tick them and *Save (n)*. Each page becomes its own channel, with the client chosen in *Add channel*. A page that can't be saved doesn't stop the others; the picker says which ones weren't added and why. With billing on, pages beyond the plan's channel limit aren't added.

### Moving a channel to a client

*Move / add to group* lists the existing clients, *No client*, and *+ New client…*. A new name that matches an existing client (ignoring case) joins that client instead of creating a second one, and a deleted client is never brought back.

### Client reports

*Report* in the calendar toolbar: pick a client (or all channels) and a month, then *Download CSV* or *Open printable report* (a light page with the QueueUp logo, the client, the month, totals per channel and every post; print it or choose *Save as PDF*). The month follows your timezone. It lists posts, their status and links; reach and engagement are loaded live from each platform, so they stay in Analytics.

### Assigning a client when connecting

*Add channel* starts with a *Client* picker (the calendar's client filter by default). The chosen client is carried through the platform login under its OAuth state (`addChannelCustomer:<state>` in redis, one hour) and applied when the channel is created, after checking that it belongs to the workspace. Platforms with a page or account picker get it on the new channel; picking a page that is already a channel keeps that channel's client. Reconnects never change a channel's client.

### Creating posts per client

*Create post* starts with the client picker: *All clients* or one client, whose channels are then the only ones offered (channels of other clients are unselected). When a selected channel has a location setting (Facebook, Instagram, TikTok), *Add location* above the editor opens the channel settings at it.

### Separate workspaces

With `DISABLE_REGISTRATION=true` nobody can sign up, and an invited person joins the workspace that invites them. For someone who must not see your clients, such as the reviewer of a Canva or Meta app, the instance admin creates a separate workspace in **Settings → Workspace & team → New workspace**. It starts empty and opens right away. Then choose *Invite someone* there.

- The new workspace has its own clients, channels, posts, media, creatives, logs, API key and team. The instance admin is its first member.
- Switch between workspaces at the top of the page, or in *Your workspaces* on the same settings page.
- A workspace can be deleted there when it is not the open one and has no channels. People who only were in that workspace can't sign in anymore.
- The AI service, Canva and the keys of the platforms belong to the server, so they also work in the new workspace.

### Team invitations

An admin invites people in **Settings → Workspace & team → Invite someone**: by email, or with a link to send yourself. Everyone who did not join yet is listed under *Waiting to join*.

- The link opens `/join/…`. New people enter their name and a password there and are in the team; they get no company of their own. People with a QueueUp account enter their password.
- There is no sign-in with Google. Someone whose account was made with it clicks *Forgot password* once, sets a password from the email and signs in with that; the account, workspaces and posts stay the same.
- It works once and for 7 days. *Send again* gives it 7 more days. With an email address on it, nobody else can use it.
- A link opened from the email needs no activation email. A copied link does (when the server sends emails), because it does not prove the address.
- Someone removed from their only team can't sign in until they are invited again. Their account stays.

### Change your email or password

**Settings → My account** has *Change email* and *Change Password*, both ask for the current password. The new address gets a code with 6 digits first, and the old address gets a message about the change. Without an email service on the server the address changes at once. Whoever does not remember it clicks *Email me a link* in the same window, or *Forgot password* on the sign-in page.

### View the app as a member

The super admin of a workspace has *View as …* next to every member in **Settings → Workspace & team**, except other super admins and people who manage the server. The app then has the menus, clients and rights of that person, and what is done there is done in their name. The yellow bar on top has *Back to my view*; closing the browser or signing out ends it too.

- The activity log shows the action under that person, with "(by …, viewing as this person)" behind it.
- What is personal stays closed: profile, password, email settings, their Canva account, their other workspaces, and access for other apps. Notifications stay unread for them.

### Designs with AI

**Creatives → Design with AI** (it carries the name of your service, like *Design with Claude*), *Design with AI* next to an upload field, and *AI Image* in the post editor open the same window. Choose the client, say what it should show with every text and date, choose a size, and click **Make the design**. It takes a minute or two. Then say what should change, save it to Media or send it for review. The window keeps your last designs.

There are three ways to make a graphic:

- **Design:** the text service (Claude, OpenAI, Gemini and so on) writes the design and QueueUp turns it into an image. Texts, prices and logos are sharp and correct. It needs no image service. A capable model gives much better designs than a small, cheap one.
- **AI picture:** the image service makes a realistic photo or an illustration. Texts in it can come out wrong.
- **Automatic:** a design, with an AI photo in it when that looks better and an image service is set up.

The **Agent** chooses between them by what you ask for. *Graphics* in its message box makes it always use one way. MCP clients have the same tools (`designImageTool`, `designStatusTool`, `generateImageTool`).

Each design uses your API key: one or two answers of the text service, and a picture when it has one. At most three are made at the same time per organization. Designs that were not saved are deleted after 30 days.

The AI's page is opened by a browser on the server without scripts, without network access and as a user without rights, and only the image is kept.

### Brand of a client

**Creatives → Clients → Edit** has a logo for light backgrounds and one for dark backgrounds, up to six colours, the font for headings and the font for other text. Every design for that client follows them, together with the brand notes.

- **Two logos:** QueueUp measures the colour behind the logo in each design and uses the logo with more contrast, also for the next slides of a carousel and for saved layouts. With only one logo, that one is always used. Transparent PNG files look best: a logo with a box of its own colour is only used when it is clearly easier to read.

- **Google fonts** that are always there: Inter, Inter Tight, Archivo, DM Sans, Figtree, Montserrat, Outfit, Poppins, Space Grotesk, Anton, Bebas Neue, Oswald, DM Serif Display, Instrument Serif, Lora, Playfair Display, Caveat, Baloo 2, Mukta and Tiro Devanagari Marathi. The last three also have Hindi and Marathi letters.
- **Over MCP** an admin can save the website, about text, brand notes, colours, fonts and both logos (`logo`, `logoDark`) of a client with `clientBrandTool`. A connection that a member without the admin role approved gets an error.
- **Your own fonts:** upload TTF, OTF, WOFF or WOFF2 files (5 MB each, 12 per client), one for each weight. The name and the weight come from the file name, like `Gilroy-Bold.otf`. Only that client's designs use them. Upload only fonts whose license allows it.

### Canva
Settings → Design & media tools (instance admins) has Canva with the steps to create an app there (the Canva account needs MFA, and MFA a password), the scopes to tick and the redirect URL to paste there (`FRONTEND_URL` + `/canva/callback`). The client secret and the sign-ins of the members are stored encrypted. Each member, also designers and content creators, connects their own Canva account with the *Canva* button and can disconnect it there. When the scopes change, everyone has to connect again.

A design is added as PNG (one image per page, at most 35 pages), PDF or MP4 and saved in the media library. Later changes in Canva are not taken over: choose the design again. Changing the Client ID or removing the app disconnects everyone.

Someone who connected Canva also has it in the Agent (`canvaSearchTool`, `canvaCreateTool`, `canvaMediaTool`):
- It finds templates and designs. Only brand templates with data fields can be filled, which needs a paid Canva plan. In Canva: *Bulk Create* → *Labels* → give each text and image a data field, then publish it as a brand template.
- It fills a template with texts and images of the media library. The new design is in Canva and in the media library.
- It puts a graphic of `designImageTool` in Canva as an editable copy (sent as a PDF).
- It can't change single elements of a design in Canva. The AI of Canva is not used: its API is a preview, and Canva refuses apps that use it when they are reviewed.

The chats of managers are shared in the organization, also the titles of designs that were looked up in someone's Canva. These tools are not there over MCP. For tests only: `CANVA_API_URL` and `CANVA_AUTHORIZE_URL` point QueueUp to another server.

### AI assistant

The Agent page and the AI text and image buttons use the AI service chosen by the instance admin. It is set up once, in **Settings → AI assistant** or right on the Agent page, in three steps:

1. **Choose a service.** OpenAI, OpenRouter, Google (Gemini) and xAI (Grok) write texts and make images with one key. Anthropic (Claude), Mistral, DeepSeek and Groq only write; with them you can still make designs, see below. *Another service* is any with an OpenAI-compatible address, also one of your own (Ollama, LiteLLM).
2. **Get a key and paste it.** The page links to where the key is made and where credit is added.
3. **Check and save.** A good model is chosen already; *Use another model* lists the ones the key may use.

- **Images:** when the service makes them, nothing else is needed. When it doesn't, *Images* says *Not set up* with a button to add a second service just for images. The Agent and the *AI Image* button of a post offer the same setup when an image is asked for. *Make a test image* makes a real one (a few cents) and shows the reason when it fails, for example an OpenAI account that is not verified yet or a Google key without billing.
- When a service retires an image model, the next one in the list of that service is used.
- The key is tried with one very small question that also offers a tool, because the Agent works with tools. It is stored encrypted in the database and used at once by the backend, and within a minute by the background jobs. Everyone on the server shares it.
- When no service makes images and `OPENAI_API_KEY` is set, OpenAI makes them.
- Without a saved service, `OPENAI_API_KEY` of the compose file is used, with OpenAI.
- An **API key** is needed. A chat subscription (ChatGPT Plus, Claude Pro or Max) has none: the API is paid separately at the same company.
- Services are described in `libraries/nestjs-libraries/src/openai/ai.providers.ts`; a new one is an entry there.

Graphic designers and content creators have the Agent too, with their own chats and other tools: they can read their briefs, notes and clients, write captions, make images and send a creative for review. There is no tool to post, schedule, connect channels or approve, and the server decides which tools a chat gets.

## 15. Billing and error reporting

- **Billing** is off unless `STRIPE_PUBLISHABLE_KEY` is set, and `DISABLE_BILLING=true` turns it off even when it is. With billing off every feature is unlocked, the billing pages, menu item and upgrade prompts are hidden (`/billing` opens the calendar) and the Stripe / payment webhook routes answer 404. The frontend reads it at runtime, no rebuild needed.
- **Sentry** is only used with your own `NEXT_PUBLIC_SENTRY_DSN`: without it nothing is initialised or sent, in the browser or on the server. Source maps are uploaded at build time only when `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` and `SENTRY_PROJECT` are all set.

## 16. Tests

`pnpm test:unit` runs the unit tests (Vitest, `*.spec.ts` in `libraries/` and `apps/backend`, `apps/orchestrator`). The *Build* workflow runs them on every push. They cover each platform's login link and callback address, the Setup check (missing keys, extra setup, quotas), old X tokens ending in `:o2` and the cleanup of abandoned connects.
