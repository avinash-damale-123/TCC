-- First-time Google sign-in registration requests require explicit administrator approval.
-- Google OAuth secrets are stored in Vercel, never in this database or source.
ALTER TABLE users ADD COLUMN IF NOT EXISTS google_subject text UNIQUE;
CREATE TABLE IF NOT EXISTS google_registration_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 email text NOT NULL UNIQUE,
 google_subject text NOT NULL UNIQUE,
 requested_name text NOT NULL DEFAULT '',
 department text NOT NULL DEFAULT '',
 justification text NOT NULL DEFAULT '',
 status text NOT NULL DEFAULT 'awaiting_details' CHECK(status IN ('awaiting_details','pending','approved','rejected')),
 requested_at timestamptz NOT NULL DEFAULT now(),
 decided_at timestamptz,
 decided_by uuid REFERENCES users(id),
 approved_user_id uuid REFERENCES users(id),
 review_note text NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS google_registration_review_idx ON google_registration_requests(status,requested_at DESC);
