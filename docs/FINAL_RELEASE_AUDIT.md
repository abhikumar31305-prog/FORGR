# FORGR Final Product Readiness Audit

**Audit date:** 2026-12-23
**Audit mode:** Read-only implementation and verification audit
**Overall status:** **NOT READY FOR PUBLIC/PRODUCTION RELEASE**

## 1. Executive summary

FORGR has substantial implemented functionality, but the current code still contains confirmed tenant-isolation defects and deployment/supply-chain blockers. The strongest immediate risks are unscoped nested student queries in duplicate-ID scenarios, unscoped audit/import/report queries, global student resolution during login and guidance, and production configurations that enable billing simulation. These issues prevent a production-readiness claim.

The frontend is buildable and tested, the backend suite passes, and SQLite migrations pass. PostgreSQL migration verification and external Razorpay verification remain not executed.

## 1.1 Finalization implementation update - 2026-12-23

The tenant-isolation implementation now includes institution scoping in core student/nested CRUD helpers, dashboards, AI guidance, bulk import operations and institution audit/import history. Migration 007 adds institution ownership to audit, import history, prediction logs and drift reports. Automatic student/parent account creation during login was removed to prevent unauthorized account provisioning.

The frontend now includes a Super Admin institution-management route and page using existing institution APIs. Unsafe frontend fallback student ID `"1001"` calls were removed from the audited feature pages.

The remaining release blockers are external PostgreSQL/Razorpay verification and ML evidence. The repository cannot be diffed or its remote/branch verified because `.git` is absent.

## 2. Current architecture

- **Frontend:** React 19, TypeScript, Vite, React Router, Recharts.
- **Backend:** FastAPI, SQLAlchemy, Pydantic.
- **Database:** SQLite for tests/local use; PostgreSQL model for production.
- **Authentication:** JWT access/refresh sessions with bcrypt password hashes and server-side token-session records.
- **Institutional domain:** Institution, User, Student, Cohort, CohortMembership, and InstitutionInvitation models.
- **Billing:** Institution-scoped subscriptions and payment transactions plus Razorpay order/verification/webhook paths.
- **ML:** Persisted Random Forest backlog/placement payloads, employability rule scoring, and TF-IDF career recommendations.
- **Deployment:** Docker Compose, Render, Kubernetes manifests, Vercel frontend configuration, and GitHub Actions CI.

## 3. Verified functionality

| Workflow | Status | Evidence |
|---|---|---|
| User login and refresh/logout | Implemented/tested | 76 backend tests include login, refresh reuse rejection, and logout revocation. |
| Institution CRUD/invitations/cohorts | Implemented/partially verified | Institution test module exists; backend and migration implementation exists. |
| Super Admin backend role | Implemented/partially verified | Backend role and institution endpoints exist. Frontend role/UI integration is missing. |
| Institution Admin permissions | Implemented/partially verified | Cross-institution institution/member tests exist. Broader nested-route coverage is incomplete. |
| Student create/list/profile | Implemented | Backend routes and frontend pages exist. |
| Student nested CRUD | Implemented with P0 isolation defects | Main routes call tenant-aware access checks, but CRUD helper queries are not always institution-scoped. |
| CSV bulk imports | Implemented with P0/P1 defects | Validation, preview, history, quota and replace modes exist; nested and clear operations have unscoped paths. |
| Cohort creation/membership | Implemented | Migration 005 and institution/cohort tests exist. |
| Dashboards and analytics | Implemented/partial | Role dashboards use institution-scoped dashboard entry points, but shared aggregation queries may not scope nested rows. |
| Profile completeness | Implemented | Profile JSON and student profile update paths exist. |
| Employability scoring | Implemented | Rules-based calculator and placement model exist. |
| AI risk and placement predictions | Implemented without validated evidence | Persisted model artifacts and fallbacks exist; evaluation evidence is incomplete. |
| Subscription plans/quota | Implemented/tested on SQLite | Institution-scoped migration and billing tests pass on SQLite. |
| Razorpay order/verification | Implemented; external provider untested | Server-side lookup and amount/status checks exist, but no real checkout/provider test executed. |
| Webhooks | Implemented; external delivery untested | Signature validation exists, unknown orders return success, and real delivery/retries are unverified. |
| Invitation acceptance | Implemented/tested | Hashed expiring single-use invitation token implementation and reuse test exist. |
| Frontend admin workflows | Implemented/partial | Billing, import, audit and dashboard pages exist. Institution-management pages are absent. |

## 4. Exact test results

| Check | Result |
|---|---|
| `python -m compileall -q backend` | PASS |
| `python -m pytest backend/tests -q` | PASS - 76 passed |
| Fresh disposable SQLite migrations 001-006 | PASS |
| SQLite migration 006 downgrade/re-upgrade | PASS |
| Full SQLite base downgrade/re-upgrade | PASS |
| Frontend `npx vitest run --reporter=verbose` | PASS - 10 passed |
| Frontend `npm run lint` | PASS |
| Frontend `npx tsc --noEmit -p tsconfig.app.json` | PASS |
| Frontend `npm run build` | PASS |
| `npm audit --audit-level=low` | FAIL - 2 high vulnerabilities |
| Docker Compose config | PASS with warnings; secrets blank and `version` obsolete |
| PostgreSQL migrations 001-006 | NOT TESTED |
| PostgreSQL constraints/transactions | NOT TESTED |
| Real Razorpay checkout/payment/webhook | NOT TESTED |

## 5. Critical security findings

### P0 - Critical security/data-isolation

1. **Nested student records are not always institution-scoped.** Duplicate IDs are allowed through `uq_student_institution_student_id`, but `backend/crud.py` resolves academics, attendance, skills, placements, portfolios, profiles, and risk records with `student_id` only in numerous helpers.
2. **Global student resolution can select a cross-institution record.** `backend/crud.py:get_student_by_identifier` and `_get_student_or_raise` query without institution context. Login and AI guidance also resolve students globally.
3. **Replace/import clear operations can delete duplicate-ID records.** `backend/API/bulk_import.py:_clear_previous_student_data` filters nested tables by `student_id` only for a set of IDs found in the requested institution, so matching IDs in another institution can be deleted.
4. **Individual dataset import updates are not institution-scoped.** Several existing-record queries in `backend/API/bulk_import.py` filter only `student_id`, then update nested records.
5. **Account deletion and profile operations can collide across institutions.** `backend/main.py:delete_account` deletes nested records by `student_id` without an institution constraint.
6. **Audit/import/consent and ML monitoring data lack complete tenant boundaries.** `get_audit_logs`, `get_import_history`, consent admin reports, prediction logs, drift reports and cohort analysis contain global or incomplete queries.

### P1 - Required before production

- Docker Compose defaults `FORGR_ALLOW_BILLING_SIMULATION=true`.
- `render.yaml` explicitly enables billing simulation.
- Render uses wildcard CORS and wildcard allowed hosts.
- Docker Compose/Render secrets and database passwords require deployment-specific validation; Compose defaults to blank/`change-this-password`.
- Real production PostgreSQL migration verification is absent.
- Real Razorpay test/live checkout, lookup, and webhook delivery are absent.
- Import history and audit tables lack institution ownership columns.
- `FORGR_UPLOADS_DIR` is not used by the resume-storage implementation.
- Resume upload/download has type/size and path-name checks but no malware scanning or persistent-object-storage strategy.
- Frontend stores access and refresh tokens in `sessionStorage`; XSS remains a security consideration.
- Login permits account auto-creation/auto-linking behavior that can produce unexpected tenant and role state.
- Password reset and invitation providers are log-only, not an actual email delivery adapter.
- Password policy and frontend copy can be inconsistent (minimum six versus reset minimum eight).
- Super Admin is absent from frontend types/routes and no institution-management UI exists.

## 6. Frontend deficiencies

### P1/P2 findings

- Settings “Save Account Profile” does not persist the name or backend account details.
- Email/weekly/sound preferences are local UI state and are not persisted or sent to an API.
- Institution Admin/Institution CRUD/Invitation/Cohort management has no dedicated frontend workflow.
- Super Admin role cannot be represented by frontend types or routed to an admin page.
- Landing page contains marketing/achievement/demo claims that are not all supported by executed product evidence.
- Billing test guide and instant activation UI expose demo/simulation concepts that must not appear or operate in production.
- Several feature pages use fallback student ID `"1001"` when `studentId` is missing, producing a potentially incorrect API request.
- Placement page allows the UI to submit a client-supplied employability score/probability even though backend recalculation may later replace/ignore it.
- Loading, empty and error states exist broadly, but no consistent empty-state or retry design standard is present.
- Responsive CSS and accessibility attributes exist, but comprehensive keyboard/navigation and screen-reader verification was not executed.
- Frontend tests cover authentication/API behavior only; role pages and institution workflows lack meaningful interaction coverage.

## 7. ML assessment

### P1 deficiencies

- Backlog training has real-dataset support, but falls back to 1,000 synthetic samples and heuristic labels.
- Placement training can use synthetic 1,000-row labels derived from the weighted four-readiness-score formula.
- Training uses random `train_test_split` and does not implement institution-aware or time-aware holdouts.
- No persisted external evaluation report or production promotion gate was found.
- No fairness, calibration, leakage, or cross-institution generalization evaluation was found.
- The active model artifacts can be replaced or trained without a documented approval workflow.
- The backlog inference combines a persisted model with a separate heuristic risk override in `ml_service.py`.
- Employability output is primarily deterministic weighted-rule scoring, not evidence of a validated supervised model.
- Career recommendations use TF-IDF/cosine similarity plus rules and are genuinely exposed through API; no quality benchmark was found.
- Frontend pages use risk, placement, and employability outputs, so output limitations are visible to users but not disclosed with model/validation status.

## 8. Deployment and operations

- CI blocks lint/tests/build where configured, but no dedicated PostgreSQL migration or Razorpay sandbox job was found.
- K8s manifest contains placeholder database and application secrets that must be replaced through a Secret manager.
- Docker Compose is not safe until secrets, database credentials, Redis password and billing simulation settings are supplied.
- `render.yaml` requires a database and production environment but enables wildcard CORS/hosts and billing simulation.
- No verified backup/restore, upload persistence, secret rotation or migration rollback procedure was executed.
- A repository is not tracked by Git metadata in this workspace, preventing diff/branch/commit and change-integrity verification.

## 9. npm audit

Current `npm audit --audit-level=low` results:

| Package | Installed | Path | Severity | Status |
|---|---:|---|---|---|
| `axios` | 1.20.0 | Direct dependency | High | `npm audit fix` available, but application impact and compatible update must be tested |
| `es-toolkit` | 1.50.0 | Transitive through Recharts | High | `npm audit fix` available, but package compatibility must be tested |

## 10. Exact files requiring change

- `backend/crud.py`
- `backend/auth.py`
- `backend/main.py`
- `backend/API/bulk_import.py`
- `backend/API/backlog.py`
- `backend/routers/ml_monitoring.py`
- `backend/routers/consent.py`
- `backend/models.py`
- `backend/schemas.py`
- `backend/alembic/versions/` - add tenant ownership migration only if implementation requires schema repair
- `backend/tests/` - add duplicate-ID cross-institution and unscoped-route tests
- `backend/API/billing.py`
- `docker-compose.yml`
- `render.yaml`
- `k8s/00-infrastructure.yaml`
- `frontend/src/types/auth.ts`
- `frontend/src/utils/routes.ts`
- `frontend/src/App.tsx`
- `frontend/src/pages/features/SettingsPage.tsx`
- `frontend/src/context/AuthContext.tsx`
- `frontend/src/api/client.ts`
- `frontend/package.json`
- `frontend/package-lock.json`
- `MASTER_LAUNCH_PROGRESS.md`
- `docs/FINAL_RELEASE_AUDIT.md`

## 11. Prioritized finalization plan

### P0 - Stop production work until fixed

1. Add institution_id scoping to every student/nested-record CRUD helper and global resolution path.
2. Repair bulk-import replace, update and nested-record operations to enforce institution ownership.
3. Scope account deletion, AI guidance, audit/import history, consent reports and ML logs.
4. Add duplicate student-ID cross-institution tests and run the complete suite on disposable databases.
5. Add institution-aware uniqueness and foreign-key enforcement wherever missing.

### P1 - Required before production

1. Disable billing simulation in Docker/Render/Kubernetes production paths.
2. Complete disposable PostgreSQL migration 001-006 and upgrade/downgrade testing.
3. Execute Razorpay test checkout, authoritative verification and signed webhook delivery.
4. Replace or validate frontend npm dependencies and rerun all frontend checks.
5. Implement Super Admin frontend routing and institution administration UI.
6. Add secure notification/email provider support for invitations and password reset.
7. Replace placeholder CORS/hosts/secrets and verify persistent uploads/backups.
8. Add ML holdout data, metrics reports and promotion gates.

### P2 - Product-quality hardening

1. Persist account/preferences settings and remove misleading fallback behavior.
2. Add frontend institution workflow and cross-role E2E tests.
3. Add consistent loading/empty/error/retry states.
4. Run accessibility and responsive-browser testing.
5. Improve API transaction and partial-failure behavior.

### P3 - Optional enhancement

1. Malware scanning and cloud object storage for uploads.
2. Enhanced chart bundling and bundle optimization.
3. Human-review/correction workflow for ML outputs.
4. Additional deployment automation and backup verification.

## 12. Release-readiness assessment

**Release readiness: NOT READY.**

The application passes the available SQLite, backend, frontend and build checks, but confirmed tenant-isolation defects, incomplete Super Admin frontend integration, unresolved npm advisories, untested PostgreSQL compatibility and unverified real Razorpay behavior are release blockers.
