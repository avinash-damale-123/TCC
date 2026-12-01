# TCC — Team Command Center

Satguru internal task and project-management application. Developed against the approved TCC requirements, using Next.js, TypeScript, Google Workspace SSO and PostgreSQL.

## Important current status
This repository contains a **functional application foundation**, not a fully verified production product. Core task, project, directory, feedback and delegation APIs are present. Advanced recurrence scheduling, actual file uploads, multi-step approval sequencing, reporting exports, email digests, structured UAT execution and integrations are NOT yet implemented end-to-end. These remain delivery backlog items.

## Local setup
1. **Make this repository private in GitHub settings.** Do not add internal employee lists to a public repository.
2. Create a new Neon PostgreSQL database.
3. Copy .env.example to .env.local and fill DATABASE_URL, NEXTAUTH_SECRET, NEXTAUTH_URL, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, ADMIN_EMAILS, ALLOWED_DOMAIN.
4. In Google Cloud OAuth, configure authorized redirect URI http://localhost:3000/api/auth/callback/google.
5. Run npm install.
6. Run npm run db to apply the SQL schema (never run migrations against an unknown production database).
7. Run npm run dev and open http://localhost:3000.
8. Sign in with the email included in ADMIN_EMAILS. That account is provisioned as super_admin; other employees need to be added before they can access TCC.

## Connecting to Vercel
- Import this repository after the reviewed feature branch is merged to main.
- Framework preset: Next.js. Root directory: ./
- Configure the same environment variables in Vercel Project Settings. Set NEXTAUTH_URL to the deployment URL, and add its Google OAuth callback URI.
- Run the database migration against the intended Neon database before sign-in.
- Run npm run typecheck and npm run build. Do not enable automatic Production release until UAT and access controls are tested.
- Preview and Production should use distinct databases and secrets.

## Security and permissions
- Personal tasks are filtered by creator in read paths, including for administrators.
- Official self-owned task creation is available to members; third-party assignment requires authorized delegation.
- Administrators can provision allowlisted accounts; access to Google Workspace alone does not grant TCC membership.
- No secrets or employee data belong in the source repository.
- Detailed threat modeling, audit coverage and permission test cases are needed before Production.

## Contents
- app/: Next.js App Router pages and API.
- components/Console.tsx: responsive TCC workspace.
- lib/: authentication, Postgres access and task permission logic.
- db/001_init.sql: relational schema.
- scripts/migrate.mjs: creates the initial tables.
- docs/RELEASE-PLAN.md: delivery backlog and readiness gates.

## Verified against source
Source files and GitHub commits are present. A deployed Vercel environment and a configured Neon database have not been connected or tested in this conversation; do not interpret repository commits as working production deployment.
