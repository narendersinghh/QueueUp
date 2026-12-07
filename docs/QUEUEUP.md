# QueueUp setup notes

This covers what changed from Postiz v2.26.1, the new environment variables, and how to move an existing Postiz deployment over.

## 1. Moving an existing Postiz deployment to QueueUp

QueueUp has X OAuth 2.0 and LinkedIn Page support in its source code. If your Postiz deployment works around these with startup patches (a custom compose `command:` that edits files with `sed`, a mounted patch volume, a helper container), those can go away.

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
| `INSTAGRAM_CONFIG_ID` | Instagram without a Facebook Page | The Configuration ID of a *Facebook Login for Business* configuration of the Facebook app (Unified Login). Needs `FACEBOOK_APP_ID` / `FACEBOOK_APP_SECRET` too. See section 4.1 |
| `INSTAGRAM_APP_ID` / `INSTAGRAM_APP_SECRET` | Old Instagram Login channels | Only for Instagram channels connected before the switch to Unified Login (their webhooks) |
| `LINKEDIN_PERSONAL_ORG_SCOPES` | Optional | `true` brings back Postiz's old behaviour (personal app also asks for organization scopes). Leave it unset |

`X_API_KEY` / `X_API_SECRET` and `LINKEDIN_CLIENT_ID` / `LINKEDIN_CLIENT_SECRET` keep their old meaning.

Every platform's keys and callback URL are listed in section 13, and *Settings → System → Setup check* shows which ones this server has.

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
- Go to *Settings → Hashtag groups* and create named sets, up to 30 hashtags each. A group can belong to one client or to all clients.
- In the post editor, the **#** button next to the signature button inserts a group and skips any hashtags already in the post. The editor only lists groups for the client whose channels are selected.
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
- **Instagram (without Facebook Page)**: the person logs in with Meta's **Unified Login** (a *Facebook Login for Business* configuration) and shares one or more Instagram accounts with QueueUp, then picks the account to add. No Facebook Page is needed. The account must be a professional account (Business or Creator); personal accounts can't be published to through Meta's API. Switching is free in the Instagram app: *Settings → Account type and tools → Switch to professional account*.

The tile used Meta's older *Instagram API with Instagram Login* before. New Meta apps can't use it (Instagram answers "Invalid platform app"), so the tile now uses Unified Login. Channels connected the old way keep working: their tokens start with `IG` and still go to `graph.instagram.com`; new ones publish through `graph.facebook.com`.

Meta app setup (developers.facebook.com, the same app as Facebook):

1. *Your app → Add product → Facebook Login for Business*.
2. *Facebook Login for Business → Configurations → Create configuration*: login variation **General**, access token **System-user access token**, token expiration **Never**, assets **Instagram accounts**, permissions `instagram_basic` and `instagram_content_publish` (add `instagram_manage_comments` and `instagram_manage_insights` for first comments and analytics, and `instagram_manage_messages` for automations).
3. Copy the configuration's **Configuration ID** into `INSTAGRAM_CONFIG_ID`.
4. *Facebook Login for Business → Settings → Valid OAuth Redirect URIs*: add `<FRONTEND_URL>/integrations/social/instagram-standalone` (exactly, `https`).
5. While the app is in Development mode, only people with a role on the app can log in. To let any client connect, the app needs Business Verification, Advanced Access for the permissions above in App Review, and Live mode (section 6).
6. Restart QueueUp. *Settings → System → Setup check* should show the platform as *Ready*, and *Add channel* shows **Instagram (without Facebook Page)**.

Without `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET` and `INSTAGRAM_CONFIG_ID` the tile is hidden (an instance admin sees it greyed out with the missing names), instead of sending people to a Meta error page. `INSTAGRAM_APP_ID` / `INSTAGRAM_APP_SECRET` are only needed for channels connected the old way (their webhooks).

This was written from Meta's published flow and has not been tried against a live Meta app yet: use the *Test post* button on a channel after connecting it. *Reconnect channel* works for these channels too (the account must be selected again in Meta's dialog). Comment and message automations aren't offered for channels connected this way yet; they still work for channels connected with the old Instagram Login.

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
- **Instagram accounts without a Facebook Page (Twani Aesthetics, Apex Development, Apex Properties).** They can't connect yet. The code for Unified Login is in place (section 4.1), but it needs the Facebook Login for Business configuration and its ID in `INSTAGRAM_CONFIG_ID`, and, for accounts whose owners have no role on the Meta app, Business Verification, App Review and Live mode. Until then, linking each account to a Facebook Page and using *Instagram (Facebook Business)* is the only way.
- **YouTube quota and the unverified Google app.** The default quota is 10,000 units a day, about 6 uploads. Request a quota increase and app verification in Google Cloud (project seo-dn).
- **Passwords.** QueueUp never asks for a client's social media password. Platforms forbid it, and their APIs only accept the "log in and allow" flow (OAuth).

## 7. Logs

Admins (workspace ADMIN or SUPERADMIN) get **Logs** in the side menu.

- **Activity Log**: sign-ins, posts scheduled, edited or deleted, channels connected, settings changed, API calls. Request bodies are never stored, only what happened and who did it.
- **Error Logs**: errors from the browser (crashes, failed requests), the API, background workers, the database and the social platforms (a post that failed to publish). The same error is grouped into one row with a count. Select rows to mark them resolved, reopen or delete them, or download them as a .txt file.
- **Retention**: activity and errors are kept 90 days by default. Change it in Settings → Logs & retention (7 to 365 days). Old rows are removed every hour.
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
2. The `postiz` service already has `WATCHTOWER_URL: 'http://watchtower:8080'`, `WATCHTOWER_TOKEN: '${WATCHTOWER_TOKEN:-}'` and the label `com.centurylinklabs.watchtower.enable: 'true'`. In an older compose file, add the three.
3. Start it: `docker compose --profile updater up -d`. The `watchtower` service runs with `--label-enable --http-api-update --cleanup`: it only touches containers with the label, it only updates when QueueUp asks (no periodic polling) and it removes the old image.
4. Private package: Watchtower needs the registry login. Run `docker login ghcr.io` on the server (a token with `read:packages`) and uncomment the `/root/.docker/config.json:/config.json:ro` volume of the watchtower service.
5. Open *Settings → Updates* and click *Update now*. The page shows the steps (downloading, restarting, starting the new version), the elapsed time and a bar based on how long the last update took, then reloads by itself. QueueUp keeps running while the image downloads and is down for about a minute while it restarts. You can leave the page or reload it: the update continues on the server and the page picks it up again. If Watchtower finishes without replacing QueueUp, or nothing happens within 20 minutes, check `docker logs watchtower`.

The image installs its dependencies in a layer of their own, so an update downloads only what changed when the dependencies did not, and the container no longer downloads the Prisma CLI each time it starts.

Watchtower runs `containrrr/watchtower:1.7.1` with `DOCKER_API_VERSION=1.44` (Docker Engine 25 and newer refuse its default). On an older engine, lower it.

| Variable | Where | Notes |
|---|---|---|
| `WATCHTOWER_URL` | postiz | `http://watchtower:8080`. Both must be set for one-click updates |
| `WATCHTOWER_TOKEN` | postiz | The same value as `WATCHTOWER_HTTP_API_TOKEN` of the watchtower service |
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

The pages are public (no login) and linked from the login screen. The instance admin fills in the company name, contact email, website, address and effective date under **Settings → System → Legal pages**; until then the values of `LEGAL_COMPANY_NAME`, `LEGAL_CONTACT_EMAIL`, `LEGAL_ADDRESS`, `LEGAL_WEBSITE` and `LEGAL_EFFECTIVE_DATE` (YYYY-MM-DD) in the compose file are used, and without those the company name falls back to the domain. A value saved in Settings always wins over the compose file. Each page has a built-in template that covers Meta, X, LinkedIn and Google/YouTube (including Google's Limited Use rules), and can be replaced with your own text (`## ` for headings, `- ` for list items, up to 20,000 characters a page).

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

*Settings → System → Setup check* (instance admin only, like *Updates* and *Legal pages*) lists every platform with:

- the environment variables it needs, each marked set or missing. Only the names are shown, never the values;
- the callback URL to paste in the platform's developer console, with a copy button;
- *Missing keys*, *Ready*, *Needs extra setup* (the keys are set but the platform needs more, listed as steps: Google My Business), *No server keys needed* (people connect with their own API key, instance URL, wallet or the browser extension) or *Not checked* (the platform doesn't declare its keys: use the table below), and whether it is hidden with `HIDDEN_PROVIDERS`.

A platform with a missing key can't be connected: *Add channel*, invite links and the MCP *Connect Channel* tool leave it out, and asking for its login URL (dashboard, public API or a connect link) answers `400` ("not set up on this server yet, ask the instance admin"; the variable names are only shown here), instead of sending the person to the platform with `client_id=undefined`. Channels already connected keep working and can always be reconnected: a reconnect is never refused, so a LinkedIn Page connected through `LINKEDIN_CLIENT_ID` before still reconnects with it. Instance admins still see it in *Add channel*, greyed out with *Not set up*; hovering shows the missing variables and clicking opens the Setup check. Add the variables to the server's environment (compose file or `.env`) and restart QueueUp.

### Credits, rate limits and quotas

Under the platform list, Setup check asks the platforms what this server's apps have left, with the server keys (never a channel's login), each time the page opens:

- **X:** the API credit balance of the developer account (`GET /2/usage/credits`, pay-per-use plans), read with an app token made from `X_API_KEY` / `X_API_SECRET`, or `X_BEARER_TOKEN` if set. Red at $0: posting fails until credits are added in the X Developer Console.
- **Meta:** the Facebook app's rate-limit use of the last hour (the `X-App-Usage` header: calls, CPU and time, the highest is shown). Shared by Facebook and both Instagram platforms. Meta throttles the app at 100%.
- **YouTube:** Google doesn't report the quota left, so QueueUp counts the videos sent to YouTube (published or failed) in the last 24 hours against the default of about 6 a day (10,000 units, 1,600 per upload, reset at midnight Pacific time).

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
| Instagram (without Facebook Page) | `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET`, `INSTAGRAM_CONFIG_ID` | `<FRONTEND_URL>/integrations/social/instagram-standalone` |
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

### Client reports

*Report* in the calendar toolbar: pick a client (or all channels) and a month, then *Download CSV* or *Open printable report* (a light page with the QueueUp logo, the client, the month, totals per channel and every post; print it or choose *Save as PDF*). The month follows your timezone. It lists posts, their status and links; reach and engagement are loaded live from each platform, so they stay in Analytics.

### Assigning a client when connecting

*Add channel* starts with a *Client* picker (the calendar's client filter by default). The chosen client is carried through the platform login under its OAuth state (`addChannelCustomer:<state>` in redis, one hour) and applied when the channel is created, after checking that it belongs to the workspace. Platforms with a page or account picker get it on the new channel; picking a page that is already a channel keeps that channel's client. Reconnects never change a channel's client.

### Creating posts per client

*Create post* starts with the client picker: *All clients* or one client, whose channels are then the only ones offered (channels of other clients are unselected). When a selected channel has a location setting (Facebook, Instagram, TikTok), *Add location* above the editor opens the channel settings at it.

## 15. Billing and error reporting

- **Billing** is off unless `STRIPE_PUBLISHABLE_KEY` is set, and `DISABLE_BILLING=true` turns it off even when it is. With billing off every feature is unlocked, the billing pages, menu item and upgrade prompts are hidden (`/billing` opens the calendar) and the Stripe / payment webhook routes answer 404. The frontend reads it at runtime, no rebuild needed.
- **Sentry** is only used with your own `NEXT_PUBLIC_SENTRY_DSN`: without it nothing is initialised or sent, in the browser or on the server. Source maps are uploaded at build time only when `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` and `SENTRY_PROJECT` are all set.

## 16. Tests

`pnpm test:unit` runs the unit tests (Vitest, `*.spec.ts` in `libraries/` and `apps/backend`, `apps/orchestrator`). The *Build* workflow runs them on every push. They cover each platform's login link and callback address, the Setup check (missing keys, extra setup, quotas), old X tokens ending in `:o2` and the cleanup of abandoned connects.
