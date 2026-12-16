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

## Project rules and interface philosophy

These rules guide feature choices, interface design, implementation, and release checks.

- **Make purpose visible.** Use layout, grouping, icons, status, and progress visuals first. Keep labels brief, avoid repeated explanations, and use text for essential instructions, errors, and decisions.
- **Use surfaces instead of boxes.** Separate content with spacing, background tone, and restrained elevation. Avoid decorative outlines around every control. Keep a clear keyboard-focus indicator.
- **Keep workflows coherent.** Reuse existing records and patterns; do not add a second feature that solves the same task. Every new control should connect to a real next step and show loading, success, empty, and error states.
- **Design for a small team.** Optimize for the current group of roughly 25 people. Prefer simple permissions and a short setup path over enterprise infrastructure that does not serve a real workflow.
- **Protect speed and older devices.** Keep startup work and dependencies lean, lazy-load optional UI, avoid unnecessary animation and repeated requests, and check narrow layouts.
- **Make access predictable.** Enforce permissions in the API, show user IDs as the primary in-app identity, and keep private contact details and credentials out of public UI and Git.
- **Build accessible interactions.** Support keyboard and touch, meaningful accessible names, visible focus, adequate targets, and concise status feedback. Do not hide the focus treatment to achieve a borderless look.
- **Do not promise absent behavior.** Keep the TODO list honest, document limitations, and only expose a workflow after its permissions, empty/error states, and connected actions work.

### Search decision

Global Quick Search is intentionally removed. Its implementation searched only navigation labels while implying it could search all workspace data. Use the existing navigation and page-specific filters. Reintroduce a global search only when it can return permission-checked records, describe the result scope, and work with keyboard, touch, and assistive technology.

### Design references

The interaction rules draw on [Nielsen Norman Group's usability heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/), [Apple's Human Interface Guidelines for search fields](https://developer.apple.com/design/human-interface-guidelines/search-fields), and [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/). These are guidance for decisions, not a substitute for testing with the team's actual workflows.

## Sign in

For a fresh local development database, `pnpm db:seed` creates one administrator and no sample business records:

- **Email:** `administrator@vallyron.local`
- **Password:** `vallyron`

Set a different `SEED_ADMIN_PASSWORD` before seeding a production workspace. The local default is for development only; change it before exposing the app to a network.

## Vercel deployment

The repository is a pnpm monorepo. Create two Vercel projects connected to the same Git repository:

1. **Web** — Root Directory `apps/web`, Next.js framework.
2. **API** — Root Directory `apps/api`, NestJS framework; Vercel detects `src/main.ts` automatically.

For both projects, verify **Include source files outside of the Root Directory in the Build Step** is enabled so the workspace packages under `packages/` are available. Keep Vercel's detected install and build commands unless its build output identifies a concrete issue. Do not set a root `vercel.json` that overrides framework detection.

### Production configuration

Provision a managed PostgreSQL database and a Redis service reachable from Vercel and the worker host. Apply migrations from a trusted release runner before serving traffic; do not run migrations in each app build. Set the following Vercel environment variables for Preview and Production as appropriate:

| Variable | Web project | API project | Purpose |
| --- | --- | --- | --- |
| `DATABASE_URL` | Yes | Yes | Same PostgreSQL database for web authentication and API records. |
| `BETTER_AUTH_SECRET` | Yes | Yes | Same long, random secret in both projects. |
| `BETTER_AUTH_URL` | Yes | Yes | Canonical HTTPS web URL used by Better Auth. |
| `WEB_URL` | Yes | Yes | Canonical HTTPS web URL for trusted origins and API CORS. |
| `NEXT_PUBLIC_AUTH_URL` | Yes | — | Canonical HTTPS web URL used by the browser auth client. |
| `NEXT_PUBLIC_API_URL` | Yes | — | Canonical HTTPS API URL ending in `/api`. Redeploy after changing it because it is embedded at build time. |
| `REDIS_URL` | — | Yes | Redis connection for the API queues; also configure it on the worker host. |
| `BLOB_STORE_ID` | — | Connected store | Connect a private Blob store to the API project; Vercel supplies its store ID and OIDC auth. |
| `BLOB_READ_WRITE_TOKEN` | — | Worker host | Private Blob token for a worker running outside Vercel. Keep it secret. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Yes | Worker host | Mail delivery for invites, password reset, and queued messages. |

Use production values in Vercel's environment settings, not in Git or the local `.env.example`. Keep Preview secrets and databases separate from Production where possible. Do not expose the sample seed credentials to a public deployment.

### Required production services and known limits

- **Database:** Vercel no longer offers its former standalone Postgres product; connect a supported Postgres provider from the Vercel Marketplace or use another managed Postgres service. Point both projects at the same database and run `pnpm db:migrate` once for each release before routing users to it.
- **Administrator:** After the first migration, run `pnpm db:seed` once with a unique, strong `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`; keep those values out of the public app and unset them after seeding. The seed command is a release operation, not a Vercel build step.
- **Queued work:** The API creates BullMQ queues and expects Redis. Build the API and its workspace dependencies with `pnpm --filter "@vallyron/api..." build`, then run `pnpm --filter @vallyron/api start:worker` on a persistent Node service with the same database and Redis, plus SMTP settings. Vercel Functions do not keep a worker process running between requests.
- **Uploaded files:** Employee documents, client files, receipts, and generated PDFs use local storage in development and a private Vercel Blob store in Vercel. Connect a private Blob store to the API project before enabling uploads; the API rejects file operations if Vercel storage is missing instead of writing to temporary function disk. A worker outside Vercel needs a private `BLOB_READ_WRITE_TOKEN`. Migrate existing local files before moving a live workspace. Never use public storage for HR, finance, or client documents.
- **Realtime:** The API currently keeps Socket.IO room state in memory. Vercel supports WebSockets with Fluid Compute, but multiple function instances need shared pub/sub coordination for reliable cross-instance updates. Configure and verify that coordination before relying on realtime in production.

### Release sequence

1. Create the database, Redis, SMTP account, private Vercel Blob store, and persistent worker service.
2. Connect the Git repository to the two Vercel projects above and configure each environment.
3. Run the database migrations and seed the first administrator from a trusted runner.
4. Deploy Preview, verify sign-in, API health at `/api/health`, invitation/reset email, queue processing, private file upload/download, permissions, and narrow-screen behavior.
5. Promote to Production only after the realtime coordination limit above has been addressed and backups have been restored successfully in a rehearsal.

References: [Vercel monorepos](https://vercel.com/docs/monorepos), [NestJS on Vercel](https://vercel.com/kb/guide/ship-a-nestjs-app-on-vercel), [Vercel Postgres options](https://vercel.com/docs/postgres), [private Vercel Blob](https://vercel.com/docs/vercel-blob/private-storage), [Vercel WebSockets](https://vercel.com/docs/frameworks/backend#websockets), [Vercel environment variables](https://vercel.com/docs/environment-variables).

## Monorepo

- `apps/web`: Next.js application and interface.
- `apps/api`: NestJS API, authentication, access rules, and background jobs.
- `packages/db`: PostgreSQL schema and Drizzle migrations.
- `packages/shared`: shared Zod contracts and types.

The stack uses Node.js 22, pnpm 10.12.1, PostgreSQL 17+, Next.js, NestJS, Better Auth, and Turborepo. Redis is optional and is only needed for the background worker.

## Local setup

Run every command below from the repository root so pnpm and Turborepo discover the complete workspace. One root `.env` is shared by the API, web app, database migration config, and seed command; per-app env files are not needed.

### Prerequisites

- Install Node.js 22 LTS, Git, and PostgreSQL 17 or Docker Desktop.
- The app and API need PostgreSQL. Redis is not required for sign-in or ordinary records.
- Enable Corepack and activate the pinned pnpm version:

```powershell
corepack enable
corepack prepare pnpm@10.12.1 --activate
pnpm --version
```

The last command should print `10.12.1`.

### Fresh clone to running app

```powershell
git clone https://github.com/sree10102007/vallyron_ERP.git
Set-Location vallyron_ERP
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Generate a private auth secret:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

Open `.env` and replace `BETTER_AUTH_SECRET` with that value. Keep `.env` local; it is ignored by Git. The example database URL uses PostgreSQL on port `5433`; Redis uses port `6379`.

Start PostgreSQL. With Docker Desktop:

```powershell
docker compose up -d postgres
```

Or start your local PostgreSQL 17+ service and make sure `.env` points to it. Then install, migrate, seed, and run the app:

```powershell
pnpm install --frozen-lockfile
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Leave that terminal open. The app is at [http://localhost:3000](http://localhost:3000), and the API health check is [http://localhost:4000/api/health](http://localhost:4000/api/health). Sign in with `administrator@vallyron.local` and the password set by `SEED_ADMIN_PASSWORD` (the development default is `vallyron`).

To stop the Docker database, run `docker compose down` from the repo root. This preserves the database volume. To remove the local database volume and all local records, use `docker compose down -v`.

For background email/PDF jobs, start Redis and the worker in a second terminal:

```powershell
docker compose up -d redis
pnpm worker
```

### Checks

Run these from the repository root after installing dependencies:

```powershell
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

`pnpm build` uses the web app's `.next` directory. Stop `pnpm dev` before building, then restart it to return to development mode.

### Troubleshooting

- **`DATABASE_URL is required` or sign-in returns an error:** confirm `.env` exists in the repository root, restart `pnpm dev` from the root, and check that Docker reports both services healthy with `docker compose ps`.
- **PostgreSQL connection refused:** check the host port `5433` with `docker compose ps`; this repo maps container port 5432 to host port 5433.
- **Background jobs do not run:** Redis is optional for the main app. If you need background email/PDF jobs, start Redis with `docker compose up -d redis` and run `pnpm worker` in a second terminal.
- **Seeded password is rejected:** `pnpm db:seed` is safe to rerun, but it does not reset an existing account's password. For a new local database, preserve the named Docker volume if you need its records; otherwise intentionally reset the local volume with `docker compose down -v`, then start services, migrate, and seed again.
- **Port 3000 or 4000 is already in use:** stop the older app process before starting another copy. Avoid running `next dev` and `next build` against the same `.next` directory at the same time.

The web app runs at [http://localhost:3000](http://localhost:3000); the API runs at [http://localhost:4000/api](http://localhost:4000/api).

## Documentation and screenshots

The live app is available locally at `http://localhost:3000`.

## Product visuals

The visuals below are scalable SVG illustrations of the product direction and shared workflows. They contain no workspace records or personal data.

![Illustrated Vallyron workspace overview](docs/screenshots/workspace-overview.svg)

![Connected people, client, purchasing, notification and reporting workflows](docs/screenshots/connected-workflows.svg)

## TODOs

These are follow-up production and workflow tasks. Completed items are checked; unchecked items are still open and should not be treated as available product behavior.

### Product workflows

- [ ] Attendance: add company timezone and holiday settings, editable attendance corrections with audit history, and clear late/remote/half-day statuses.
- [x] Leave: configure leave types and allowances; prevent overlapping requests; show weekday balances; notify requesters when a request is approved or declined.
- [ ] Payroll: add pay-run periods, payslips and payment status; validate salary record effective dates; review statutory deductions and tax treatment with an India payroll specialist before calculating them.
- [ ] Purchasing: add purchase-order line items, tax, delivery dates, approval and receipt flows; link received items to inventory and vendor bills to expenses.
- [ ] Inventory: add stock movement history, locations, low-stock thresholds, adjustments with reasons and reconciliation reports.
- [ ] Quotations: add editable line items, discounts and taxes; generate a branded PDF; support send, accept, decline, expiry reminders and conversion to an invoice.
- [ ] Reports: add date range and team filters, CSV/PDF export, saved reports and access checks for sensitive payroll data.
- [ ] Notifications: add reminders for mentions, due dates and project discussions, plus per-user preferences. Task assignments and leave decisions already create linked notifications.
- [ ] Add pagination and page-level search to attendance, leave, payroll, vendors, purchase orders, inventory, quotations and notifications as datasets grow. Add global search only when it can return permission-checked records and clearly name its scope.

### Production readiness

- [ ] Configure production email delivery and verify employee invitation links end to end.
- [ ] Configure production PostgreSQL, Redis, SMTP, a persistent worker, private file storage, and tested backups/restores. See the Vercel deployment guide and known limits above.
- [ ] Replace the local development administrator password and rotate all deployment secrets before exposing the app.
- [ ] Expand automated API and browser tests to cover authorization, CRUD workflows, empty states and failure recovery. `pnpm test` currently covers leave date and balance rules.
- [ ] Review employee, salary, client and finance data access policies before onboarding a real team.

## Data notes

Amounts are stored as integer paise. Invoice tax components and line totals are persisted as issue-time snapshots. Client and project records are archived through soft deletion; audit entries retain a record of changes. Uploads and generated PDFs use local filesystem storage in development and private Vercel Blob storage when the API project is connected to a private store. `UPLOAD_DIR` works only on a host with a persistent private volume. A standalone worker host needs `BLOB_READ_WRITE_TOKEN`.
