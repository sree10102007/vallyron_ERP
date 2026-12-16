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
- [ ] Add pagination and search to attendance, leave, payroll, vendors, purchase orders, inventory, quotations and notifications as datasets grow.

### Production readiness

- [ ] Configure production email delivery and verify employee invitation links end to end.
- [ ] Deploy PostgreSQL, Redis and private persistent upload storage; test backups and restore.
- [ ] Replace the local development administrator password and rotate all deployment secrets before exposing the app.
- [ ] Expand automated API and browser tests to cover authorization, CRUD workflows, empty states and failure recovery. `pnpm test` currently covers leave date and balance rules.
- [ ] Review employee, salary, client and finance data access policies before onboarding a real team.

## Data notes

Amounts are stored as integer paise. Invoice tax components and line totals are persisted as issue-time snapshots. Client and project records are archived through soft deletion; audit entries retain a record of changes. Uploads use local storage in development. Configure `UPLOAD_DIR` for persistent private storage in a deployment.
