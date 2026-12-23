# FORGR Finalization Audit

## Audit scope

This audit covers the repository's frontend, backend, database migrations, ML
implementation, tests, Docker/Kubernetes configuration, Vercel/Render
configuration, CI configuration, and existing operational documentation.

## Architecture

- **Frontend:** React 19, TypeScript, Vite, React Router, Recharts
- **Backend:** FastAPI, SQLAlchemy, Pydantic
- **Database:** SQLite for local/testing, PostgreSQL for production
- **ML:** Persisted scikit-learn models for backlog risk and placement
  readiness, with career and employability helpers
- **Authentication:** JWT access/refresh tokens and server-side role checks
- **Roles:** Student, faculty, placement cell, parent, recruiter, administrator
- **Deployment:** Docker Compose, Kubernetes, Render, and Vercel
- **Supporting systems:** Redis rate limiting, Prometheus/Sentry hooks,
  Razorpay billing, resume uploads, CSV imports, audit logging

## Feature implementation matrix

| Area | Status | Evidence |
|---|---|---|
| Public landing/login | Implemented | React routes and lazy-loaded pages |
| Student dashboard/profile | Implemented | Student dashboard and profile API |
| Academic and attendance views | Implemented | Dedicated frontend and backend routes |
| Skills and portfolio | Implemented | Skill/portfolio models and update routes |
| Placement readiness | Implemented | Placement model, API, and dashboard |
| Risk alerts | Implemented | Backlog inference and dashboard |
| Role dashboards | Implemented | Six server-side role-specific dashboards |
| Bulk CSV import | Implemented with risk | Preview, validation, history, quota and rollback paths |
| Razorpay billing | Implemented with safeguards | Plan, order, signature, subscription, and simulation paths |
| Consent/privacy | Partially implemented | Consent records and account export/deletion exist |
| Company/drive/interview workflows | Not implemented | No company, drive, application, or interview models/routes found |
| Predictive model evaluation artifacts | Partial | Metrics are printed/saved in training scripts, but no evaluation reports or CI gate |
| Production backup/restore automation | Documentation exists | Runbooks exist; automated verification was not found |

## Critical findings

### 1. [Critical] Existing initial migration was incompatible with SQLite
The separate `op.create_foreign_key` call was unsupported by SQLite migrations.
The initial migration has been changed to define `linked_profile_id` as a
foreign key at table creation time.

**Affected:** `backend/alembic/versions/001_initial_schema.py`

### 2. [Critical] Docker Compose requires secrets to be supplied
The Compose file has blank defaults for `FORGR_SECRET_KEY` and
`FORGR_SEED_PASSWORD`, and Docker Compose emitted warnings for both.

**Affected:** `docker-compose.yml`

**Required action:** Provide strong unique values before production startup.

### 3. [Resolved] Seed accounts and bulk imports no longer use predictable fallback passwords
Production startup requires `FORGR_SEED_PASSWORD`. Development requires an
explicit test password or uses the test-only password in test fixtures.
The previous `demo123` fallback and password-hash equivalence fallback were
removed.

**Affected:** `backend/crud.py`, `backend/API/bulk_import.py`,
`backend/security.py`

**Required action:** Reject missing seed passwords in production, force a
password change, and avoid identical temporary passwords across accounts.

### 4. [High] Public recruiter and parent capabilities need broader workflow testing
An institution tenant model and direct student access checks now exist.
Negative tests cover cross-institution profiles and student listing. Additional
cross-institution dashboard/file/workflow tests remain recommended.

**Affected:** backend student access checks and dashboard aggregation

### 5. [Resolved] Test and deployment workflows no longer suppress critical failures
The CI frontend test, frontend audit, and backend security commands no longer
use `|| true`.

**Affected:** `.github/workflows/ci.yml`

## High findings

### 6. [High] NPM dependency exposure
`npm ci` reports 25 vulnerabilities: 13 moderate, 7 high, and 5 critical.

**Affected:** frontend dependency tree

### 7. [High] Frontend lint currently fails
ESLint rejects three explicit `any` usages in the API client and password pages.

**Affected:** `frontend/src/api/client.ts`,
`frontend/src/components/auth/UpdatePasswordModal.tsx`,
`frontend/src/pages/features/SettingsPage.tsx`

### 8. [High] Refresh token flow is incomplete on the frontend
The frontend stores a refresh token but does not call `/auth/refresh`, so users
depend on access-token expiry handling instead of token renewal.

**Affected:** auth context, API client, and auth service

### 9. [High] ML evaluation is not production-gated
Training scripts print and save metrics, but there are no persisted evaluation
reports, calibration analysis, fairness review, or promotion gates.
Some package data is synthetic when the real dataset is absent.

**Affected:** `backend/ml/backlog/train.py`,
`backend/ml/placement/train.py`, and model artifacts

### 10. [High] Deployment configuration has operational mismatches
- Render allows wildcard-host and simulation billing values.
- Docker Compose defaults seed/secret values to blank.
- `FORGR_UPLOADS_DIR` is declared but resume storage does not use it.
- The frontend contains a hardcoded production backend fallback.

**Affected:** `render.yaml`, `docker-compose.yml`, `backend/main.py`,
`frontend/src/api/client.ts`

## Medium findings

- Pydantic class-based `Config` declarations are deprecated.
- Python code uses deprecated `datetime.utcnow()` in billing and tests.
- Password policy requires only six characters.
- Frontend testing documentation references Axios and test components that do
  not match the current fetch-based implementation.
- The CI is not running `npm audit` as a blocking check.
- No institution/tenant boundary model exists.
- Resume downloads do not appear to use malware or content scanning.
- Model explanations expose feature importance, but there is no stored
  human-review/correction workflow.
- Docker/Alembic startup should be validated with a clean PostgreSQL database.

## Low findings

- Obsolete Docker Compose `version` property is ignored and should be removed.
- The README and public experience should be kept synchronized as implementation
  changes.
- The frontend bundle includes large chart chunks; route-level lazy loading is
  already present but chart chunk review may help.

## Verified validation

- Phase 1 backend: **59 pytest tests passed**
- Frontend build: **passed**
- Frontend Vitest: **10 tests passed**
- Backend Python compile: **passed**
- Docker Compose syntax: **passed**
- Frontend dependencies: **0 npm vulnerabilities**
- Initial SQLite migration: **failed before the migration fix**
- Clean SQLite migration after fix: **passed**
- Tenant migration 002: **upgrade and downgrade reupgrade passed on SQLite**
- Institution migrations 003-004: **fresh upgrade passed on SQLite**
- Migration 004: **downgrade/reupgrade passed on empty SQLite data**
- Phase 2 institution tests: **6 passed**
- Full backend suite: **65 passed**
- Phase 2.1 independent backend suite: **67 passed**
- Billing and tenant regression suite: **68 passed**
- Migration 006 billing tenant scope: **fresh upgrade, downgrade and reupgrade passed**
- Fresh migrations 001-005: **passed**
- Frontend Vitest: **10 passed**
- Frontend lint/build: **passed**
- npm audit: **0 vulnerabilities**
- PostgreSQL migration: **not verified locally; Docker engine unavailable**

## Top ten production blockers

1. Supply validated production secrets and remove predictable seed fallbacks.
2. Verify PostgreSQL and production rollout of tenant migration 002.
3. Replace or gate the current ML models with reproducible evaluation evidence.
4. Fix and revalidate every migration from a clean database.
5. CI now fails critical lint, test, build, and audit checks.
6. Frontend lint and explicit `any` violations: **resolved**
7. Dependency vulnerability set: **resolved by npm audit**
8. Refresh-token renewal and logout revocation: **implemented and tested**
9. Verify payment, backup, restore, and persistent-upload behavior.
10. Implement missing placement workflows or clearly isolate them behind
   controlled/internal access.

## Prioritized implementation plan

### Immediate

- Re-run clean migrations against SQLite and PostgreSQL.
- Remove fallback passwords in production paths.
- Remove CI failure suppression.
- Fix lint violations and dependency exposures.
- Complete frontend refresh behavior.

### Next

- Add tenancy models or a defensible institution-level boundary.
- Add reproducible ML evaluation reports and promotion checks.
- Replace deprecated Pydantic/Python APIs.
- Strengthen password and session controls.
- Add end-to-end role and CSV workflows.

### Before public launch

- Test backups/restores.
- Verify Razorpay in test mode.
- Provide synthetic demo data and isolated demo accounts.
- Verify responsive/accessibility behavior.
- Prepare security, privacy, terms, testing, and release documentation.
