# Institution Management

## Permission model

- **Super Admin:** Creates, updates, activates and deactivates institutions.
  Can assign any supported role and access institution records for platform
  operations.
- **Institution Admin:** Can view, update and manage users, cohorts and
  invitations only within its own `institution_id`.
- **Faculty / Placement / Student / Parent / Recruiter:** Tenant-scoped
  operational roles. They cannot create institutions or change institution
  membership.

## Institution API

- `POST /api/institutions`
- `GET /api/institutions`
- `GET /api/institutions/{institution_id}`
- `PATCH /api/institutions/{institution_id}`
- `POST /api/institutions/{institution_id}/activate`
- `POST /api/institutions/{institution_id}/deactivate`
- `PATCH /api/institutions/{institution_id}/users/{user_id}`
- `POST /api/institutions/{institution_id}/invitations`
- `POST /auth/invitations/accept`
- `GET /api/institutions/{institution_id}/cohorts`
- `POST /api/institutions/{institution_id}/cohorts`

Institution creation and deactivation require Super Admin access. Institution
updates and membership changes verify the caller's institution unless the caller
is a Super Admin.

## Secure onboarding

1. A Super Admin or authorized Institution Admin creates or selects an
   institution.
2. The institution creates a cohort.
3. An invitation is created for an account email and role.
4. FORGR generates a random token and stores only its SHA-256 hash.
5. The invitation is delivered through the configured notification provider.
6. The recipient accepts the invitation with a secure password.
7. Acceptance consumes the invitation once and assigns the user to the
   institution.

Invitation expiry is seven days. Expired or reused invitations are rejected.

## Deactivation behavior

Inactive institutions reject normal authenticated role access. Super Admin
access remains available for platform recovery and reactivation.
