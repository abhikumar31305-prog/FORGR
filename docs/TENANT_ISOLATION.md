# Tenant Isolation

## Tenant boundary

The primary tenant key is `institutions.id`. Users and students carry an
`institution_id`; institutional student data also carries tenant ownership.

Migration 004 changed student and nested data identifiers to be unique
within an institution rather than globally:

- Student
- Academic
- Attendance
- Skill
- Placement
- Portfolio
- Risk Prediction
- Student Profile

## Backend enforcement

Tenant isolation is enforced in server-side authorization and queries:

- Direct student access validates the target student's institution.
- Student listing filters `Student.institution_id`.
- Admin, faculty, placement and recruiter dashboards filter by institution.
- Institution endpoints verify Super Admin or matching Institution Admin
  ownership.
- Invitation and cohort operations verify institution ownership.
- Unified and master CSV replacement/import operations receive the caller's
  institution ID.
- Nested CSV data receives the importing institution ID.
- Institution member reassignment rejects cross-tenant reassignment for
  Institution Admin users.
- Super Admin is permitted cross-institution student access only through
  explicit platform operations.

Frontend filtering is not considered an isolation mechanism.

## Cross-institution tests

Backend tests cover:

- Unauthorized institution creation
- Institution detail access by an Institution Admin outside its tenant
- Cross-institution student profile access
- Cross-institution student listing
- Institution-scoped cohorts
- Institution-scoped invitation acceptance
- Same student identifier in two institutions through CSV processing

Additional workflow tests are still recommended for file download, report
export, notifications and placement-drive resources as those features evolve.
