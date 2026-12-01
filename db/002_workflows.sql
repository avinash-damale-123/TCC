-- TCC additive schema improvements for approved requirements.
-- Apply after 001_init.sql. No destructive operation.
CREATE TABLE IF NOT EXISTS deadline_requests(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 task_id uuid NOT NULL REFERENCES tasks(id),
 requester_id uuid NOT NULL REFERENCES users(id),
 proposed_due_at timestamptz NOT NULL,
 reason text NOT NULL CHECK(length(trim(reason)) >= 3),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
 reviewer_id uuid REFERENCES users(id),
 review_note text,
 created_at timestamptz NOT NULL DEFAULT now(),
 resolved_at timestamptz
);
CREATE INDEX IF NOT EXISTS deadline_requests_task_idx ON deadline_requests(task_id,status);

CREATE TABLE IF NOT EXISTS task_templates(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 name text NOT NULL UNIQUE,
 category text NOT NULL DEFAULT 'general',
 description text NOT NULL DEFAULT '',
 default_priority text NOT NULL DEFAULT 'medium',
 approval_mode text NOT NULL DEFAULT 'self' CHECK(approval_mode IN ('self','single','multi')),
 checklist jsonb NOT NULL DEFAULT '[]'::jsonb,
 created_by uuid REFERENCES users(id),
 active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS task_approval_steps(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 task_id uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
 step_number integer NOT NULL CHECK(step_number >= 1),
 reviewer_id uuid NOT NULL REFERENCES users(id),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','returned')),
 decided_at timestamptz,
 remarks text,
 UNIQUE(task_id,step_number)
);
CREATE INDEX IF NOT EXISTS approval_step_task_idx ON task_approval_steps(task_id,step_number);
CREATE TABLE IF NOT EXISTS recurrence_occurrences(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 template_task_id uuid NOT NULL REFERENCES tasks(id),
 occurrence_date date NOT NULL,
 task_id uuid NOT NULL UNIQUE REFERENCES tasks(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(template_task_id,occurrence_date)
);
CREATE TABLE IF NOT EXISTS holiday_calendar(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 name text NOT NULL,
 holiday_date date NOT NULL,
 scope text NOT NULL DEFAULT 'global',
 UNIQUE(name,holiday_date,scope)
);
CREATE TABLE IF NOT EXISTS notification_preferences(
 user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 email_digest text NOT NULL DEFAULT 'daily' CHECK(email_digest IN ('off','daily','weekly')),
 task_assigned boolean NOT NULL DEFAULT true,
 overdue boolean NOT NULL DEFAULT true,
 review_requested boolean NOT NULL DEFAULT true,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS release_versions(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tool_id uuid NOT NULL REFERENCES tools(id),
 version text NOT NULL,
 environment text NOT NULL DEFAULT 'preview',
 notes text NOT NULL DEFAULT '',
 status text NOT NULL DEFAULT 'planned',
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tool_id,version,environment)
);
CREATE TABLE IF NOT EXISTS feedback_history(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 feedback_id uuid NOT NULL REFERENCES feedback(id),
 actor_id uuid REFERENCES users(id),
 previous_status text,
 next_status text NOT NULL,
 notes text,
 created_at timestamptz NOT NULL DEFAULT now()
);
