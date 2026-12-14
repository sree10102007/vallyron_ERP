# Vallyron ERP

Vallyron is a shared workspace for a small team to coordinate projects, client work, day-to-day activity, messages, and marketing follow-ups. The interface keeps current work visible without putting an organizational hierarchy in the way.

## Workspace areas

- **Home** brings together assigned work, personal updates, team conversations, and notifications.
- **My work** holds individual todos and project assignments.
- **Projects** connect a brief, client record, team assignments, progress updates, and discussion.
- **Team activity** shows progress and task changes across the team, with teammate and day filters.
- **Messages & notes** provides shared team channels and private colleague conversations.
- **Clients** and **Marketing** keep client records, outreach activity, call outcomes, and follow-ups together.
- **Features & preferences** lets teammates hide areas from their own navigation and switch shared areas on or off.

Team members share visibility into project, client, activity, and marketing records. Personal navigation preferences and direct conversations remain individual. The navigation sidebar and content sections can be collapsed to keep screens focused.

## Sign in

For a fresh local development database, `pnpm db:seed` creates one administrator and no sample business records:

- **Email:** `administrator@vallyron.local`
- **Password:** `vallyron`

Set a different `SEED_ADMIN_PASSWORD` before seeding a production workspace. The local default is for development only; change it before exposing the app to a network.

## Monorepo

- `apps/web`: Next.js application and interface.
- `apps/api`: NestJS API, authentication, access rules, and background jobs.
- `packages/db`: PostgreSQL schema and Drizzle migrations.
- `packages/shared`: shared Zod contracts and types.

The stack uses Node.js 22+, pnpm 10+, PostgreSQL, Better Auth, and Turborepo.

## Local setup

1. Copy `.env.example` to `.env` and set a private `BETTER_AUTH_SECRET`.
2. Start local services with `docker compose up -d`.
3. Install dependencies with `pnpm install`.
4. Apply database migrations with `pnpm db:migrate`, then create the administrator with `pnpm db:seed`.
5. Start the web app and API with `pnpm dev`.

The web app runs at [http://localhost:3000](http://localhost:3000); the API runs at [http://localhost:4000/api](http://localhost:4000/api).

## Documentation and screenshots

The live app is available locally at `http://localhost:3000`.

### Marketing workspace

![Vallyron marketing workspace](docs/screenshots/marketing.jpg)

## TODOs

- [ ] Configure production email delivery for employee invitations.
- [ ] Deploy PostgreSQL, Redis, and private persistent upload storage.
- [ ] Replace the local development administrator password before exposing the app.
- [ ] Complete the remaining planned modules: attendance, payroll, vendors and purchasing, inventory, quotations, reports, and notifications.
- [ ] Capture Home and Projects screenshots for this README.

## Data notes

Amounts are stored as integer paise. Invoice tax components and line totals are persisted as issue-time snapshots. Client and project records are archived through soft deletion; audit entries retain a record of changes. Uploads use local storage in development. Configure `UPLOAD_DIR` for persistent private storage in a deployment.
