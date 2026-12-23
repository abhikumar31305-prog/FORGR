# FORGR Security Hardening

## Authentication

- Passwords use bcrypt via `hash_password` and `verify_password`.
- Development seed/password setup requires `FORGR_SEED_PASSWORD`; production
  startup raises if it is absent. There is no `demo123` fallback.
- Access and refresh JWTs contain expiration and unique JWT IDs.
- Access and refresh tokens are stored as SHA-256 hashes in `auth_tokens`.
- Logout revokes all active access and refresh records for the user.
- Refresh requests consume the presented refresh token and issue a new pair.
- Reusing a consumed refresh token is rejected.
- Access requests verify that the presented token is still active in the
  server-side session table.
- The frontend automatically tries `/auth/refresh` once after an HTTP 401 and
  retries the original request.

The API uses bearer tokens rather than cookies, so cookie flags are not
applicable. Deployments must still use HTTPS and secure proxy configuration.

## Tenant Isolation

- `institutions` is a new SQLAlchemy and Alembic tenant boundary.
- Students and users have `institution_id` foreign keys with an index.
- Migration `002_add_institution_isolation.py` backfills existing rows to the
  default institution.
- Direct student access verifies both role authorization and institution
  ownership.
- Student listing and role dashboards pass the authenticated user's
  `institution_id` into server-side queries.
- Cross-institution profile and student-list negative tests have been added.

Tenant isolation is not complete for every workflow that may eventually need
cross-institution access; all future models and queries must include explicit
institution constraints.

## Frontend Dependencies

Before Phase 1 hardening, npm audit reported 25 vulnerabilities. Compatible
updates and Vitest major upgrades resolved all findings.

Verified package changes:

- `vitest`: from `^1.0.0` to `^5.1.2`
- `@vitest/ui`: from `^1.0.0` to `^5.1.2`

Post-update `npm audit --audit-level=moderate`: **0 vulnerabilities**

No `npm audit fix --force` update was used.

## CI/CD

The GitHub Actions workflow no longer suppresses backend security audit,
frontend test, or frontend npm audit failures with `|| true`.

Critical checks include:

- Backend compile
- Backend pytest
- Backend dependency audit
- Frontend lint
- Frontend Vitest
- Frontend production build
- Frontend dependency audit
- Docker builds
- Kubernetes manifest validation

## Database Migration Safety

Migration 001 was corrected for SQLite foreign-key creation. Migration 002
adds institution columns and foreign keys without deleting existing data.

Verified on disposable SQLite:

- Fresh upgrade to the migration head
- 002 downgrade
- 002 reupgrade

PostgreSQL verification could not run because Docker Desktop's engine was not
available in the local environment. PostgreSQL migration verification remains
a deployment prerequisite.

## Remaining Blockers

- Run migration 002 against an isolated PostgreSQL copy before production.
- Verify Razorpay production credentials and webhook signing.
- Verify persistent resume storage and backup/restore behavior.
- Complete institution administration workflows for creating and assigning
  institutions instead of relying on the default tenant.
- Complete reproducible ML evaluation and model-promotion gates.
- Verify production secrets and seed credentials outside source control.
