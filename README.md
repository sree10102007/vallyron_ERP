# Vallyron ERP

Internal business workspace for Vallyron Technologies. The monorepo uses Next.js, NestJS, Drizzle/PostgreSQL, Better Auth, shared Zod contracts and pnpm/Turborepo.

## Requirements

- Node.js 22 or newer
- pnpm 10 or newer
- Docker Desktop (for local PostgreSQL and Redis)

## Local setup

1. Copy `.env.example` to `.env` and set a private `BETTER_AUTH_SECRET` (32 or more random characters) and a `SEED_ADMIN_PASSWORD` of at least 12 characters.
2. Start the local services with `docker compose up -d`.
3. Install dependencies with `pnpm install`.
4. Generate and apply the database migration with `pnpm db:generate` and `pnpm db:migrate`.
5. Populate the sample workspace with `pnpm db:seed`.
6. Start the web app and API with `pnpm dev`.
7. In a second terminal, start the PDF and email worker with `pnpm worker`.

The seed creates the local administrator `aarav@vallyron.local`, with the password from `SEED_ADMIN_PASSWORD`. The same configured password is assigned to the other sample accounts; change or remove them before using a shared environment. The sample companies, contacts and financial records are fictional.

The web app runs at [http://localhost:3000](http://localhost:3000), the API at [http://localhost:4000/api](http://localhost:4000/api), and Swagger at [http://localhost:4000/api/docs](http://localhost:4000/api/docs).

## Workspace

- `apps/web`: responsive Next.js ERP with role-aware finance, HR, CRM, dashboard and settings screens
- `apps/api`: NestJS REST API, permission guards, finance, CRM, HR, reporting and background jobs
- `packages/db`: PostgreSQL schema, Drizzle migrations and database client
- `packages/shared`: shared Zod schemas and API types

## Implementation notes

Amounts are stored as integer paise. Invoice tax components and line totals are persisted as issue-time snapshots. Invoice income and approved expenses feed dashboard and P&L aggregates. Business records are archived with `deleted_at`; audit entries record create, edit and delete actions. Phase 2 tables exist in the schema and their screens currently show a Coming soon page.

Uploads use a configured local storage directory in development. Set `UPLOAD_DIR` to a private persistent volume in deployment; serve files through an authenticated API route, not a public static directory. 
