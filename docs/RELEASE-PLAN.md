# TCC release plan and verification gates

## Implemented source foundation
- Google OAuth with allowlisted administrator bootstrap and database-backed approved users.
- Role-aware task and workspace API, personal/official task separation.
- Task creation, statuses, progress and parent-completion checks.
- Delegation requests and approval by permitted team leads.
- Project and tool directories, product feedback intake and triage status.
- Initial task dashboard, list filters, task discussion and checklist creation.
- User directory / admin provisioning, SQL schema, audit events.

## Required engineering before declaring Release 1 complete
- [ ] Verify Next.js build and TypeScript with installed dependencies in a network-enabled CI runner.
- [ ] Add transaction boundaries to delegation resolution, task updates and audit writes.
- [ ] Define reviewer assignment permissions and implement independent multi-level approval sequence.
- [ ] Add team-member management and employee-to-team effective dates.
- [ ] Implement checklist completion toggles, subtasks UI and controlled deadline extension request.
- [ ] Implement recurrence scheduler with holiday calendars and idempotent occurrence generation.
- [ ] Implement private attachment storage/upload/download and file malware/size checks.
- [ ] Implement saved views, bulk actions, calendar board and CSV/Excel exports.
- [ ] Implement reminder queue and digest emails with retries and rate limits.
- [ ] Implement full test suite: privacy, cross-team authorization, audit, review transitions, SQL migrations.
- [ ] Validate Google Workspace OAuth, database permissions and backup restore before production.
- [ ] Verify PR and branch protection, separate environments and secure secret management.

## Release 2 / later
- [ ] UAT execution workflow with plans, cycles, cases, evidence and retesting.
- [ ] DOCX/PDF consolidated developer handover and version history.
- [ ] Tool releases and environments; advanced project reporting.
- [ ] Gmail integration, approved AI suggestions, duplicate detection.

## Product rules
- DEC-01: Self-, single-, multi-approval configurable by task.
- DEC-02/03: Managers delegate in scope; members request third-party delegation.
- DEC-04/63/64: Personal tasks private to creator; official self-owned task creation for members.
- DEC-66: Cross-team assignment requires receiving-team authorization.
- DEC-69: Defect closure requires retesting, separate from task completion.
- DEC-71: Production deployment requires explicit acceptance sign-off.

## Vercel handover requirements
- DATABASE_URL: dedicated Neon PostgreSQL database connection.
- NEXTAUTH_SECRET: strong random server-side secret.
- NEXTAUTH_URL: full deployed URL.
- GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET: OAuth credentials.
- ALLOWED_DOMAIN: approved Workspace domain.
- ADMIN_EMAILS: bootstrap administrator allowlist.
- OAuth callback: https://YOURDOMAIN/api/auth/callback/google.
No live secrets or employee data are stored here.
