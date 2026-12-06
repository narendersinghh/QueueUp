<p align="center">
  <img src="apps/frontend/public/queueup-512.png" width="96" alt="QueueUp logo" />
</p>

<h1 align="center">QueueUp</h1>

<p align="center">Every client's social, queued up. A social media scheduler for agencies, by <a href="https://digitalnil.com">Digital Nil</a>.</p>

---

QueueUp is a fork of [Postiz](https://github.com/gitroomhq/postiz-app) v2.26.1. It keeps everything Postiz does (calendar, 30+ channels, analytics, team roles, media library, public API) and adds the fixes and features the Digital Nil team needed to run client accounts.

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
| Brand | Postiz | QueueUp: black, `#101ec5` blue, `#f5d708` yellow; Inter Tight and Inter |

See [docs/QUEUEUP.md](docs/QUEUEUP.md) for setup notes per platform and how to move an existing Postiz deployment over.

## Run it

Same stack as Postiz: Postgres, Redis and Temporal, run with Docker Compose.

```bash
docker compose up -d
```

The image is built by `.github/workflows/build-image.yml` and published as `ghcr.io/narendersinghh/queueup`. Copy `.env.example` for local development. The settings are the same as Postiz, plus the variables listed in docs/QUEUEUP.md.

## Development

```bash
pnpm install
pnpm run prisma-db-push
pnpm run dev
```

The monorepo layout is unchanged: `apps/backend` (NestJS API), `apps/orchestrator` (Temporal workers), `apps/frontend` (Next.js) and `libraries/` (shared code).

## License

QueueUp is licensed under the GNU Affero General Public License v3.0, the same license as Postiz (see [LICENSE](LICENSE) and [NOTICE](NOTICE)). If you run a modified version as a network service, the AGPL requires that you offer its source code to the people who use it.
