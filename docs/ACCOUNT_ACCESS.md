# FORGR account access and credential lifecycle

## Account creation and roles

FORGR does not provide unrestricted public sign-up or user-selected roles.

- A fresh production database seeds only `superadmin@forgr.app`. Set a unique
  `FORGR_SEED_PASSWORD` in Render and use it only to bootstrap the platform.
- A super administrator creates institutions and invites the first institution
  administrator.
- An institution administrator invites faculty, placement staff, students, parents,
  and recruiters. Only a super administrator can invite another institution
  administrator.
- New student roster imports create student records and send individual activation
  invitations. They do not set a shared password. Invitees choose their own password.
- Invitation links expire after seven days and are single-use. Re-inviting the same
  email in the institution invalidates its previous unused invitation.

An imported or manually created student account becomes a login account after the
student accepts the invitation. Student invitations link the created user to the
matching student profile.

## Password changes and recovery

- Password reset requests return a generic response when the email is not registered.
- Reset links expire after one hour and can be used once.
- Passwords must be at least eight characters. Resetting a password revokes existing
  access and refresh sessions.
- Users can request a reset from the **Forgot Password?** link on the login page.

## Production email setup

Set these variables on the **Render backend service**. Configure a verified sender and
SMTP credentials in the Render dashboard; never commit or paste secret values into the
repository.

```text
FORGR_NOTIFICATION_PROVIDER=smtp
FORGR_FRONTEND_URL=https://forgrmvpfrontend.vercel.app
FORGR_SMTP_HOST=<your SMTP host>
FORGR_SMTP_PORT=587
FORGR_SMTP_USER=<your SMTP username>
FORGR_SMTP_PASSWORD=<your SMTP password>
FORGR_SMTP_FROM=<verified sender address>
```

SMTP uses STARTTLS with certificate validation and a bounded connection timeout.
Missing/failed invitation delivery is reported and the undelivered invitation token is
invalidated. Password-reset requests keep the same generic response for existing and
unknown emails; delivery failures are recorded in backend logs and invalidate that reset
token. The development `log` provider records only the message subject; it never logs
recipients or tokens and deliberately does not count as successful email delivery.

After configuring the Render variables, restart/redeploy the backend. Verify invitation
and password-reset delivery using test accounts before enabling production onboarding.

## Existing production databases

Seeding is intentionally a no-op once any user exists. It does not delete old demo
accounts or reset existing passwords. Audit existing accounts separately, disable any
unused demonstration users, and provision each real role by invitation. Do not share
`FORGR_SEED_PASSWORD` as a general user password.
