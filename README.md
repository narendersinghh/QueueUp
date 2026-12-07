<p align="center">
  <img src="apps/frontend/public/queueup-512.png" width="96" alt="QueueUp logo" />
</p>

<h1 align="center">QueueUp</h1>

<p align="center">Every client's social, queued up. An open-source social media scheduler for agencies, teams and creators.</p>

---

QueueUp is a fork of [Postiz](https://github.com/gitroomhq/postiz-app) v2.26.1. It keeps everything Postiz does (calendar, 30+ channels, analytics, team roles, media library, public API) and adds the fixes and features needed to run many client accounts from one place.

## What's different from Postiz

| Area | Postiz v2.26.1 | QueueUp |
|---|---|---|
| X (Twitter) | OAuth 1.0a only, which X blocks for new apps. Needed a runtime patch | OAuth 2.0 with PKCE built in (`X_CLIENT_ID`), token refresh, a clear "out of API credits" message. Old OAuth 1.0a connections keep working |
| LinkedIn Pages | One app for profiles and Pages, which LinkedIn won't approve. Needed a startup `sed` | Personal profiles and company Pages can use two separate LinkedIn apps (`LINKEDIN_PAGE_CLIENT_ID`) |
| LinkedIn hashtags | `#` escaped, so hashtags post as plain text | Hashtags post as real, clickable LinkedIn hashtags |
| Instagram / Facebook | No location, no people tags | Location tagging (search or Page ID), people tags on photos, hashtags moved to the first comment, 30-hashtag / 20-mention check before publishing |
| Meta connect | One Graph call per Page/portfolio, which hit the hourly rate limit | Fewer Graph calls when connecting |
| Hashtags | No tools | Hashtag groups per client (Settings → Hashtag groups), one-click insert in the editor, live hashtag counter |
| Connecting client channels | Someone with access logs in on your machine | **Invite client**: send a link. The client logs in to their own account and clicks Allow, and the channel is added under that client |
| Client folders | Plain group names in the channel list | Colour-coded client folders with channel counts, a channel search, and one click to show only that client on the calendar. Posts on the calendar carry their client's colour |
| Activity and error logs | None | **Logs** page for admins: who did what (kept 90 days by default, configurable), and every frontend, backend, worker, database and platform error, grouped and counted. Search, filter, bulk resolve or delete, download as .txt |
| Themes | Dark or light | Mix (default: dark navigation, light content), Light and Dark |
| Settings | One flat list | Grouped into Account, Workspace, Automation, Connections and System |
| Policy pages | Hosted elsewhere | Settings → Legal pages publishes a privacy policy, terms of service and data-deletion page at `/legal/*`, ready to paste into Meta, X and LinkedIn app settings |
| Client approval | None | **Share for review**: a link where a client approves posts or asks for changes, with badges on the calendar |
| Bulk scheduling | None | CSV import with a template and a review step before anything is created; CSV export |
| Speed of use | Mouse only | Ctrl/⌘ K command palette, calendar keyboard shortcuts, status filter and a failed-posts badge |
| Platform setup | A platform without its keys still shows in Add channel and fails on the platform's login page (`client_id=undefined`) | Settings → System → Setup check lists every platform's keys (set or missing, names only) and the callback URL to register. Platforms without keys are hidden from Add channel |
| Instagram without a Facebook Page | Shown as "Instagram (Standalone)" | Named **Instagram (without Facebook Page)**: Business and Creator accounts log in with Instagram, no Page needed (`INSTAGRAM_APP_ID`) |
| Updates | Pull the image by hand | Settings → Updates checks the GitHub repo for new commits or releases and updates through Watchtower |
| Brand | Postiz | QueueUp: black, `#101ec5` blue, `#f5d708` yellow; Inter Tight and Inter |

See [docs/QUEUEUP.md](docs/QUEUEUP.md) for setup notes per platform, every platform's environment variables and callback URL (section 13), and how to move an existing Postiz deployment over.

## Run it

Same stack as Postiz: Postgres, Redis and Temporal, run with Docker Compose.

```bash
docker compose up -d
```

The image is built by `.github/workflows/build-image.yml` and published as `ghcr.io/narendersinghh/queueup` (`:edge` follows `main`, `:latest` follows releases). Copy `.env.example` for local development. The settings are the same as Postiz, plus the variables listed in docs/QUEUEUP.md.

## Development

```bash
pnpm install
pnpm run prisma-db-push
pnpm run dev
```

The monorepo layout is unchanged: `apps/backend` (NestJS API), `apps/orchestrator` (Temporal workers), `apps/frontend` (Next.js) and `libraries/` (shared code).

## License

QueueUp is licensed under the GNU Affero General Public License v3.0, the same license as Postiz (see [LICENSE](LICENSE) and [NOTICE](NOTICE)). If you run a modified version as a network service, the AGPL requires that you offer its source code to the people who use it.
