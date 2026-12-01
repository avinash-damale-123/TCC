# TCC Google Workspace Sign-in — First-time registration and administrator approval

This feature adds optional Google Workspace OAuth to existing TCC email/password login. **It does not replace existing credentials login.**

## User journey
1. Employee selects **Sign in with Google Workspace**.
2. NextAuth verifies the Google identity and its verified `@satgurutravel.com` email address.
3. An already approved TCC employee can access the portal. A new employee is redirected to **TCC Access Registration** to provide name, department/team and business reason.
4. TCC records `pending` registration; all task/project APIs remain inaccessible.
5. Approved TCC administrator reviews requests in **People & Access → Google Workspace access approvals**. Admins may approve as member/viewer; only super administrators can grant elevated roles.
6. Approve activates an account and records reviewer, decision and audit. Reject requires a reason. Employee can view the status and resubmit after rejection.
7. Only after approval can the employee use TCC; Google OAuth identity, not simply the email domain, must match the approved account.

## Security controls
- Only Google identity with `email_verified=true` and correct corporate domain accepted.
- Google provider-subject is bound to the user to prevent another Google account claiming it.
- A Google pending session can only view or submit its own registration, not read internal TCC data.
- Approval decisions use administrator permissions, an explicit decision, account-level checks, transactions and audit logging.
- Registration requests are rate-limited; registration and approval POST requests require the same-origin header.
- Existing email/password accounts continue using their original credentials.
- If OAuth settings are absent, the Google option remains displayed but disabled and credentials login still works.

## Activation prerequisites
1. Create a Google Cloud OAuth **Web application** client under the approved Satguru Google Workspace environment.
2. Authorized redirect URI (exact): `https://tcc-beryl-six.vercel.app/api/auth/callback/google`.
3. Add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to Vercel **Production**. Store secret as Sensitive. Never put values in GitHub, issue comments or chats.
4. Run `db/004_google_approval.sql` on the corresponding Neon database before deploying code.
5. Deploy tested code and check `/api/account` reports `googleConfigured:true` and `/api/auth/providers` lists `google`.
6. Test: invalid domain, unverified email, first-time registration, pending API denial (HTTP 401), admin approval, rejection and resubmission, duplicate Google identity, existing credentials login, and role-protected data.

**Release gate:** The GitHub repo must be private before importing employee details. Actual Google OAuth handshake and access-approval flow must be tested with approved Workspace accounts. Build readiness alone is not an end-to-end pass.
