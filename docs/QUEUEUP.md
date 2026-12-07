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
| `LINKEDIN_PAGE_CLIENT_ID` / `LINKEDIN_PAGE_CLIENT_SECRET` | LinkedIn company Pages | A second LinkedIn app with only the *Community Management API* product. Redirect URL: `<FRONTEND_URL>/integrations/social/linkedin-page`. Without them, Pages use `LINKEDIN_CLIENT_ID` as before |
| `LINKEDIN_PERSONAL_ORG_SCOPES` | Optional | `true` brings back Postiz's old behaviour (personal app also asks for organization scopes). Leave it unset |

`X_API_KEY` / `X_API_SECRET` and `LINKEDIN_CLIENT_ID` / `LINKEDIN_CLIENT_SECRET` keep their old meaning.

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
See section 4.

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
- **Instagram without a Facebook Page.** Meta's API only publishes to Business or Creator accounts linked to a Page. Twani Aesthetics, Apex Development and Apex Properties need their Instagram linked to their Page first.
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
5. Open *Settings → Updates* and click *Update now*. QueueUp is down for about a minute; the page waits for the new version and reloads by itself. If nothing changes within 5 minutes, check `docker logs watchtower`.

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
