<p align="center">
  <img src="apps/frontend/public/queueup-512.png" width="96" alt="QueueUp logo" />
</p>

<h1 align="center">QueueUp</h1>

<p align="center">Every client's social, queued up. An open-source social media scheduler for agencies, teams and creators.</p>

---

QueueUp schedules posts to 30+ channels from one calendar, with analytics, team roles, a media library and a public API, and has the features needed to run many client accounts from one place.

## Features

| Area | What QueueUp does |
|---|---|
| X (Twitter) | OAuth 2.0 with PKCE built in (`X_CLIENT_ID`), token refresh, a clear "out of API credits" message. Old OAuth 1.0a connections keep working |
| LinkedIn Pages | Personal profiles and company Pages can use two separate LinkedIn apps (`LINKEDIN_PAGE_CLIENT_ID`) |
| LinkedIn hashtags | Hashtags post as real, clickable LinkedIn hashtags |
| Instagram / Facebook | Location tagging (search or Page ID), people tags on photos, hashtags moved to the first comment, 30-hashtag / 20-mention check before publishing |
| Meta connect | Fewer Graph calls when connecting |
| Hashtags | Hashtag groups per client (Post tools → Hashtag groups), one-click insert in the editor, live hashtag counter |
| Connecting client channels | **Invite client**: send a link. The client logs in to their own account and clicks Allow, and the channel is added under that client |
| Client folders | Colour-coded client folders with channel counts, a channel search, and one click to show only that client on the calendar. Posts on the calendar carry their client's colour |
| Activity and error logs | **Logs** page for admins: who did what (kept 90 days by default, configurable), and every frontend, backend, worker, database and platform error, grouped and counted. Search, filter, bulk resolve or delete, download as .txt |
| Themes | Mix (default: dark navigation, light content), Light and Dark |
| Settings | Grouped into You, Workspace, Connections and This server, each entry with a line that says what it is for |
| Post tools | Hashtag groups, signatures, post templates, short links, Auto Post and Auto actions on one page of the main menu, each with how it works |
| Workspaces | The instance admin creates separate, empty workspaces, for example for the reviewer of an app |
| Policy pages | Settings → Legal pages publishes a privacy policy, terms of service and data-deletion page at `/legal/*`, ready to paste into Meta, X and LinkedIn app settings |
| Client approval | **Share for review**: a link where a client approves posts or asks for changes, with badges on the calendar |
| Bulk scheduling | CSV import with a template and a review step before anything is created; CSV export |
| Speed of use | Ctrl/⌘ K command palette, calendar keyboard shortcuts, status filter and a failed-posts badge |
| Platform setup | Settings → Setup check lists every platform's keys (set or missing, names only) and the callback URL to register. Platforms without keys are hidden from Add channel |
| Instagram without a Facebook Page | Named **Instagram (without Facebook Page)**: Business and Creator accounts log in with Instagram, no Page needed (`INSTAGRAM_APP_ID`) |
| Updates | Settings → Updates checks the GitHub repo for new commits or releases and updates through Watchtower |

See [docs/QUEUEUP.md](docs/QUEUEUP.md) for setup notes per platform, every platform's environment variables and callback URL (section 13), and how to move an existing deployment over.

## Run it

QueueUp needs Postgres, Redis and Temporal. Docker Compose starts all of them:

```bash
docker compose up -d
```

The image is built by `.github/workflows/build-image.yml` and published as `ghcr.io/narendersinghh/queueup` (`:edge` follows `main`, `:latest` follows releases). Copy `.env.example` for local development. The variables are explained in docs/QUEUEUP.md.

## Development

```bash
pnpm install
pnpm run prisma-db-push
pnpm run dev
```

The monorepo: `apps/backend` (NestJS API), `apps/orchestrator` (Temporal workers), `apps/frontend` (Next.js) and `libraries/` (shared code).

## License

QueueUp is licensed under the GNU Affero General Public License v3.0 (see [LICENSE](LICENSE)). It is based on an AGPL-3.0 project, credited in [NOTICE](NOTICE). If you run a modified version as a network service, the AGPL requires that you offer its source code to the people who use it.
