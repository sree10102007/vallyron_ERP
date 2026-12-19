# Product and architecture plan

## Product boundary

Build one focused workspace for a team of roughly 25 people. Keep it as a modular monolith with one web app, one API, and PostgreSQL. Redis is only for background jobs and is not required for the basic web/API workflow. Do not add microservices, a separate search cluster, or a new dependency for a feature that can use the existing stack.

The app should work on small screens and low-powered devices by keeping the first screen useful, client JavaScript small, tables paged on the server, and data requests shared and cached. A browser from 2010 may not support the current Next.js runtime, so the target is low-end hardware running a supported browser rather than legacy-browser compatibility.

## Canonical identity and records

- Teams group active teammates by membership. Team-scoped message channels inherit that roster; workspace channels remain visible to users with Messages access. Channel discovery, reads, and sends all check current membership, and inactive teams do not expose scoped channels.
- `users.id` is the immutable internal user ID and the foreign key for authorship, permissions, assignments, audit records, and notifications. Show that ID in teammate and account UI instead of using email as the person’s identifier.
- Keep email as a private contact field for sign-in, invitations, password recovery, and messages the user explicitly sends. Never use email as a database relationship key.
- `employees.employee_code` identifies an employment record; it is distinct from the account’s `users.id`. Link the records through `employees.user_id`.
- Clients, vendors, projects, invoices, payments, expenses, tasks, attendance, leave, and inventory each have one canonical record. Other screens link to those records by ID rather than copying their data.

## How the workflows connect

```text
People and access ──> projects ──> tasks, updates, messages, notifications
       │                  │
       ├──> attendance ──> leave approvals
       └──> salary records ──> payroll periods and payslips

Clients ──> quotations ──> invoices ──> payments
    └──────> projects

Vendors ──> purchase orders ──> receipts ──> inventory movements
    └───────────────────────────────> expenses / vendor bills

All canonical records ──> audit log, permissions, search, reports
```

- **People and access:** roles and permissions gate every API action. Invitations create an account, employee record, and employee role in one transaction. Audit logs retain who changed a record.
- **Work:** projects own tasks and updates; task assignments use user IDs. Messages and notifications link to the project, task, or person that caused them.
- **Clients and money:** a quotation can become an invoice without re-keying its lines. Payments allocate to invoices. Expenses and vendor bills feed the same finance reports.
- **Purchasing and stock:** purchase orders hold line items; receiving creates stock movements. Quantity changes always have a movement record and reason.
- **People operations:** attendance and leave share employee IDs, company timezone, calendar rules, approvals, and notifications. Payroll reads approved attendance and effective-dated salary records; it does not duplicate those records.
- **Notifications and reports:** domain changes create one notification that links to the canonical record. Dashboards and exports read the same APIs and totals as module screens; they do not keep parallel copies.

## Keep, add, and avoid

**Keep:** the current PostgreSQL, Next.js, NestJS, TanStack Query, and shared Zod contracts. Use the existing roles, audit log, tasks, notifications, files, and settings as shared building blocks.

**Add in this order:**

1. Fix shared shell behavior, theme, mobile navigation, account IDs, loading/error states, and bounded API queries.
2. Complete the daily work loop: clients/projects → assignments/tasks → updates/messages → notifications.
3. Complete money flow: quotation → invoice → payment; vendor → purchase order → receipt → expense; reconcile reports to those records.
4. Complete people flow: timezone/calendar → attendance → leave approval/balance → effective-dated payroll periods and payslips.
5. Add pagination, search, exports, and saved reports only to the shared table/query/report primitives, then reuse them across modules.
6. Add production email, private file storage, backup/restore, authorization coverage, and deployment secret rotation.

**Avoid or remove:** email addresses as internal IDs; duplicated task and notification stores; totals maintained separately from transactions; separate CRUD implementations for every table; heavy animation in the shared shell; route-change refetches for unchanged data; optional infrastructure required for ordinary sign-in and record editing; automatic statutory payroll calculations without verified jurisdiction-specific rules.

## Performance and quality gates

- Keep the first authenticated screen useful before optional panels load. Load command search and charts only when needed.
- Cache shared feature and notification data; invalidate it on domain events instead of fetching it on every route.
- Paginate, filter, and search in SQL. Never load an unbounded table and slice it in the browser or API process.
- Prefer CSS for small transitions. Respect reduced-motion settings and keep actions usable without animation.
- Measure mobile loading and interactions against Core Web Vitals at the 75th percentile. Use a throttled low-end profile during local checks; do not claim compatibility with unsupported 2010 browsers.
- Keep no new runtime dependency unless it removes more code or solves a tested requirement. Verify frozen install, typecheck, lint, production build, API workflows, and the main browser flows before each release.
