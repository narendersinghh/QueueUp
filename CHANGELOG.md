# Changelog

QueueUp versions follow [semantic versioning](https://semver.org). Each release is a `vX.Y.Z` tag on GitHub; the image built from it is published as `:vX.Y.Z` and `:latest`.

## 0.1.0 (2026-12-07)

The first QueueUp release, built on Postiz v2.26.1 (AGPL-3.0).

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
