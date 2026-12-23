# Database Compatibility

## Supported databases

- **Development/tests:** SQLite
- **Production:** PostgreSQL

Alembic revisions 001-005 use migrations and batch operations compatible with
fresh SQLite setup. Migration 004 adds institution ownership to nested student
tables and composite uniqueness. Migration 005 adds cohort memberships.

## Verified locally

The following disposable SQLite operations passed:

- Fresh migration 001-005
- Migration 001-005 upgrade
- Migration 004 downgrade to 003
- Migration 004/005 downgrade/reupgrade path
- Migration 005 cohort membership upgrade
- Backend SQLAlchemy transaction tests

The Phase 2.1 clean backend suite passed 67 tests.

## PostgreSQL status

PostgreSQL verification is **BLOCKED** in this environment. Docker Desktop
reported that the Linux engine is unavailable.

When Docker is available, verify with a disposable database:

```powershell
docker run --name forgr-pg -e POSTGRES_USER=forgr `
  -e POSTGRES_PASSWORD=forgr-test `
  -e POSTGRES_DB=forgr_migration_test `
  -p 5432:5432 -d postgres:16-alpine

$env:FORGR_DATABASE_URL="postgresql://forgr:forgr-test@127.0.0.1:5432/forgr_migration_test"
Set-Location backend
python -m alembic -c alembic.ini upgrade head
python -m alembic -c alembic.ini downgrade 003_institution_operations
python -m alembic -c alembic.ini upgrade head
```

Use a disposable managed PostgreSQL instance if Docker cannot be enabled.
Verify foreign keys, indexes, composite uniqueness, JSON/date fields,
transactions and application startup before production migration.
