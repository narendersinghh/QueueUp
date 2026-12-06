# QueueUp setup notes

This covers what changed from Postiz v2.26.1, the new environment variables, and how to move the existing `smm.digitalnil.in` deployment over.

## 1. Moving the current Hostinger deployment to QueueUp

The current deployment runs the upstream Postiz image with two startup patches: an X OAuth 2.0 helper (the `x-oauth2` project and the `xpatch` volume) and a LinkedIn `sed` in the `postiz-agly` compose `command` block. QueueUp has both fixes in its source code, so the patches go away.

1. Build the image. Pushing to `main` or a `v*` tag runs `.github/workflows/build-image.yml`, which publishes `ghcr.io/narendersinghh/queueup` (`:edge` from `main`, `:latest` and `:vX.Y.Z` from tags). You can also run it by hand from the Actions tab (workflow_dispatch). The repository is private, so the package is too: on the VPS, run `docker login ghcr.io` with a GitHub token that has `read:packages`.
2. Back up the database: `docker exec <postgres container> pg_dump -U <user> <db> > backup.sql`.
3. In the `postiz-agly` compose file:
   - set `image:` to `ghcr.io/narendersinghh/queueup:latest`;
   - **delete the custom `command:` block** (the X patch and the LinkedIn `sed`);
   - **remove the `xpatch` volume mount**. You can stop the separate `x-oauth2` helper project after the first successful X post;
   - add the variables in section 2.
   - Keep the service, volume and database names as they are, so the data stays where it is.
4. Redeploy. On start the container runs `prisma db push`, which adds the new `HashtagGroup` table. Nothing existing changes.
5. Check:
   - the login page shows QueueUp;
   - X and LinkedIn channels still show as connected;
   - the logs no longer print `x-oauth2: patched`. That line came from the old patch, so it should be gone.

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
- Channels connected under OAuth 1.0a keep working. Reconnect @digitalnil7 once to move it to OAuth 2.0.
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
4. The client opens it and sees "Digital Nil is asking to schedule posts on your Instagram account". The page lists what this allows and what it doesn't, including that we never see their password. They click *Continue with Instagram*, log in on Instagram's own page and allow access.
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
