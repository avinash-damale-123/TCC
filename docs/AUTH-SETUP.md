# TCC Email & Password Login — Preview Setup

## Scope
This branch replaces Google OAuth with a **NextAuth Credentials** provider. Existing NextAuth sessions do not carry over; administrators and employees need password enrollment. The production deployment and its authentication are **not modified** until reviewed and merged.

## Architecture
- Email addresses are restricted to the `ALLOWED_DOMAIN` Workspace domain.
- Admin account bootstrap is restricted to `ADMIN_EMAILS` and disabled after the first fully activated super admin account exists.
- Administrators invite new users, who remain inactive until claiming a one-time invitation email link.
- Passwords are stored only as salted scrypt hashes; reset/invitation tokens are random and stored as SHA-256 hashes.
- Invitation links expire after 24 hours and reset links after 30 minutes.
- Credentials login attempts, bootstrap, password resets and token redemption are rate-limited in PostgreSQL.
- Password reset increments `users.password_version` to invalidate old sessions. Do not share logins.
- All SMTP secrets must be provided as encrypted Vercel environment variables, never committed to GitHub.

## Vercel Preview configuration
Set each variable for `Preview` restricted to the Git branch `feat/pending-requirements`:
- `DATABASE_URL` — connection string to isolated **tcc-auth-preview** Neon branch, not Neon production.
- `NEXTAUTH_SECRET` — strong randomly generated secret.
- `NEXTAUTH_URL` — stable branch preview domain.
- `APP_BASE_URL` — matching branch preview domain used for email links.
- `ALLOWED_DOMAIN` — satgurutravel.com.
- `ADMIN_EMAILS` — explicitly authorized bootstrap account(s).
- `SMTP_HOST` — smtp.gmail.com (Google Workspace with Gmail).
- `SMTP_PORT` — 465 for implicit TLS or 587 for STARTTLS.
- `SMTP_USER` — dedicated authorized Workspace mailbox (must be configured).
- `SMTP_PASSWORD` — Workspace App Password **only if permitted by Workspace policy**, or provider-specific SMTP credential (must be configured).
- `SMTP_FROM` — approved sender address, ideally matching SMTP_USER (must be configured).

Workspace policies can disable App Passwords. In that case use an authorized SMTP relay or provider, without changing the password-login design. Do **not** send credentials in chat, email, issues, or pull requests. Configure them directly in Vercel.

## Deployment and testing
1. Verify migrations `001_init.sql`, `002_workflows.sql`, and `003_email_auth.sql` on the isolated Preview database.
2. Ensure the Vercel branch Preview deployment builds and `GET /api/account` reports `authMode:credentials`.
3. Until SMTP is configured, `smtpConfigured` is false. Do not attempt real invitations; they cannot be delivered.
4. Once SMTP is configured, redeploy Preview. Visit `/login` and choose **First administrator setup** with an email in `ADMIN_EMAILS`.
5. Use the received link to set a strong password and sign in.
6. In **People & Access**, invite an employee. Verify that they receive an activation email, can activate, and see only authorized tasks.
7. Test wrong-password throttling, an expired/used link, password-reset delivery, password reset and old session invalidation.
8. Verify manager and member cannot invite users; admins can. Verify personal tasks are invisible to other users.
9. Confirm Vercel deployment protection is still enabled. A protected preview is not the same as a production sign-off.

## Release gates
- Make the GitHub repository private before putting employee data into it.
- Verify real SMTP sending and delivery; code/API and build health alone are not sufficient.
- Preview and Production must not share database credentials or authentication secrets.
- Do not promote this preview into Production without end-to-end tests, role/privacy checks and the user's production approval.
