# Vallyron Workspace

Vallyron is a tracking-first workspace for a small team to coordinate projects, attendance, client outreach, and day-to-day work. Existing finance, leave, payroll, purchasing, inventory, reporting, and other ERP workflows remain available alongside the tracking tools.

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

After the first sign-in, you can use the user ID shown in the workspace sidebar or Settings > Users with the same password. Work-email sign-in remains available for existing accounts.

## Managed platform deployment

The project runs on platforms that support either Docker containers or Node.js 22 processes. Build and run the web app, API, and background worker as separate services from the repository workspace. The web app handles sign-in and forwards browser requests through `/backend-api/*` to the API, so the browser uses one origin and session cookies work without cross-origin configuration.

### Services and commands

Use the repository root as the build context so workspace packages are available. Install once per build with `pnpm install --frozen-lockfile`.

| Service | Build command | Start command | Exposure |
| --- | --- | --- | --- |
| Web | `pnpm --filter @vallyron/web build` | `pnpm --filter @vallyron/web start` | Public HTTPS entry point. |
| API | `pnpm --filter @vallyron/api build` | `pnpm --filter @vallyron/api start` | Private service reachable from Web. |
| Worker | `pnpm --filter @vallyron/api build` | `pnpm --filter @vallyron/api start:worker` | Private background process. |

Use PostgreSQL 17+ and Redis 7+ services reachable from the API and worker. The web app also needs the same `DATABASE_URL` because it owns authentication. Run `pnpm db:migrate` once for each release before starting new app code. Run `pnpm db:seed` once for a new workspace, with a unique `SEED_ADMIN_EMAIL` and strong `SEED_ADMIN_PASSWORD`; do not use the local development defaults in production.

### Runtime configuration

Set these variables in the relevant service environments. Keep real secrets in the host's secret settings, never in Git.

| Variable | Services | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Web, API, worker, release commands | Shared PostgreSQL connection. |
| `BETTER_AUTH_SECRET` | Web and API | Same random secret, at least 32 characters. |
| `BETTER_AUTH_URL` | Web and API | Canonical public HTTPS URL for the web app. |
| `WEB_URL` | API | Canonical web origin for trusted requests. |
| `API_SERVER_URL` | Web | Reachable API origin, without `/api`; the web proxy adds that path. Prefer a private service address when available. |
| `REDIS_URL` | API and worker | Shared Redis connection for queued email and PDF jobs. |
| `UPLOAD_DIR` | API and worker | Same private, persistent shared directory for uploads and generated files. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Web and worker | Mail delivery for password resets, invitations, and queued messages. |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | One-time seed command | Credentials for the first administrator only. |

Expose only the web service to users. The API must be reachable by the web service at `API_SERVER_URL`; the worker must share the API's database, Redis, and upload directory. Platforms with ephemeral disks need a persistent private volume for `UPLOAD_DIR`. For multiple API/worker instances, mount storage that is shared across those instances. Realtime Socket.IO updates are optional and remain off unless a public `NEXT_PUBLIC_SOCKET_URL` is set when building the web app.

### Container deployment

The repository includes a multi-stage [Dockerfile](Dockerfile) and a self-hosted [Compose stack](compose.deploy.yaml). Compose starts PostgreSQL, Redis, web, API, worker, and a persistent uploads volume. It publishes only the web port; configure the host's HTTPS ingress to forward to it.

1. Install Docker Engine with Compose, clone the repository, and copy `.env.deploy.example` to `.env.deploy`.
2. Replace all example credentials. Set `DATABASE_URL` to the Compose `postgres` service, generate a strong `BETTER_AUTH_SECRET`, and use the public HTTPS URL for both `BETTER_AUTH_URL` and `WEB_URL`.
3. Start the data services, migrate the schema, and seed the initial administrator once:

```sh
docker compose --env-file .env.deploy -f compose.deploy.yaml up -d postgres redis
docker compose --profile release --env-file .env.deploy -f compose.deploy.yaml run --build --rm migrate
docker compose --profile release --env-file .env.deploy -f compose.deploy.yaml run --build --rm seed
```

4. Build and start the app services:

```sh
docker compose --env-file .env.deploy -f compose.deploy.yaml up --build -d
```

The web app is available on port `3000` by default; set `WEB_PORT` if needed. Check service health with `docker compose --env-file .env.deploy -f compose.deploy.yaml ps`. Back up PostgreSQL and the uploads volume. For other container hosts, build the `web`, `api`, and `worker` Dockerfile targets and provide the environment above. For platforms that build Node services directly, leave `NEXT_STANDALONE` unset; the ordinary Next.js start command is used. Container builds set it to produce standalone output. See [Next.js deployment output](https://nextjs.org/docs/app/api-reference/config/next-config-js/output), [pnpm Docker guidance](https://pnpm.io/10.x/docker), and [Docker Compose production guidance](https://docs.docker.com/compose/how-tos/production/).
## Monorepo

- `apps/web`: Next.js application and interface.
- `apps/api`: NestJS API, authentication, access rules, and background jobs.
- `packages/db`: PostgreSQL schema and Drizzle migrations.
- `packages/shared`: shared Zod contracts and types.

The stack uses Node.js 22, pnpm 10.12.1, PostgreSQL 17+, Redis 7+, Next.js, NestJS, Better Auth, and Turborepo. Redis backs the API queues; the worker consumes queued email and PDF jobs.

## Local setup

Run every command below from the repository root so pnpm and Turborepo discover the complete workspace. One root `.env` is shared by the API, web app, database migration config, and seed command; per-app env files are not needed.

### Prerequisites

- Install Node.js 22 LTS, Git, and PostgreSQL 17 or Docker Desktop.
- The app and API need PostgreSQL and Redis. The API uses Redis for queued email and PDF work.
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

Start PostgreSQL and Redis. With Docker Desktop:

```powershell
docker compose up -d postgres redis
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

For background email/PDF jobs, start the worker in a second terminal:

```powershell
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
- **Background jobs do not run:** confirm Redis is healthy with `docker compose ps`, then run `pnpm worker` in a second terminal.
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

### Product direction & navigation

- [ ] Make project, attendance, and outreach tracking the primary workspace entry points while keeping every current finance, leave, payroll, and ERP workflow available.
- [ ] Keep common workflows responsive on older phones and avoid unnecessary client-side work. Smoke-tested home, projects and attendance at 390 px; broader mobile coverage and older-device performance remain open.
- [x] Make Finance and More navigation groups collapsible; keep Notifications visible outside those groups.


### Product workflows

- [x] Add teams and membership controls; custom channels can be scoped to a team and inherit its membership. Existing workspace-wide channels remain shared.
- [ ] Complete user-ID sign-in verification and add employee invite links that can be shared without requiring an email address.
- [x] Project tasks and discussions are available on each project page.
- [x] Add editable project details and link collections to each project workspace.
- [x] Add a month view for outreach with contact details, outcomes, notes, follow-up dates, and daily activity indicators.
- [ ] Add company-timezone date filtering, complete activity history, and prospect-to-client funnel progress.
- [ ] Complete prospect ownership and conversion progress; lead records, outreach history, and status already exist.
- [ ] Progress charts: visualize project completion, attendance trends and marketing activity.
- [x] Add a month view of recorded attendance days.
- [ ] Add authentication login-day history, company timezone and holidays, audited corrections, and clear late/remote/half-day statuses.
- [x] Leave: configure leave types and allowances; prevent overlapping requests; show weekday balances; notify requesters when a request is approved or declined.
- [ ] Payroll: add pay-run periods, payslips and payment status; validate salary record effective dates; review statutory deductions and tax treatment with an India payroll specialist before calculating them.
- [ ] Purchasing: add purchase-order line items, tax, delivery dates, approval and receipt flows; link received items to inventory and vendor bills to expenses.
- [ ] Inventory: add stock movement history, locations, low-stock thresholds, adjustments with reasons and reconciliation reports.
- [ ] Quotations: add editable line items, discounts and taxes; generate a branded PDF; support send, accept, decline, expiry reminders and conversion to an invoice.
- [ ] Reports: add date, team and project filters, CSV/PDF export, saved reports and access checks for project, employee, client and financial data.
- [ ] Notifications: add reminders for mentions, due dates and project discussions, plus per-user preferences. Task assignments and leave decisions already create linked notifications.
- [ ] Add pagination to attendance, leave, payroll, vendors, purchase orders, inventory, quotations, employees, projects and tasks, prospects and clients, marketing activity and notifications as datasets grow.

### Production readiness

- [ ] Configure production email delivery and verify employee invitation links end to end.
- [ ] Configure production PostgreSQL, Redis, SMTP, a persistent worker, shared durable file storage, and tested backups/restores. See the managed platform deployment guide above.
- [ ] Replace the local development administrator password and rotate all deployment secrets before exposing the app.
- [ ] Expand automated API and browser tests to cover authorization, CRUD workflows, empty states and failure recovery. The 13 API rule tests pass, including checkout summary validation, and a manual smoke check covered 22 workspace routes plus local attendance check-in/out; automated browser coverage and route-level authorization tests remain open.
- [ ] Review access controls for employee, attendance, salary, client, finance and marketing records before onboarding a real team.

## Data notes

Amounts are stored as integer paise. Invoice tax components and line totals are persisted as issue-time snapshots. Client and project records are archived through soft deletion; audit entries retain a record of changes. Uploads and generated PDFs use private filesystem storage under `UPLOAD_DIR`. Production API and worker services need the same persistent directory so uploaded and generated files remain available across restarts.
