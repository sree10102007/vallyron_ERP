# Archived remote development migrations

This directory preserves the migration SQL and Drizzle snapshots that were
present on `origin/main` before the latest development source was published.

The active `packages/db/migrations` directory contains the latest development
asset and financial-integrity migrations. The archived remote migrations use
overlapping numeric prefixes and are intentionally kept outside the active
Drizzle migration directory until the two histories are reconciled.

Do not run migrations from this branch against a database until the migration
histories, journal, snapshots, and merged schema have been reconciled and
validated on a disposable database.
