CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE IF NOT EXISTS users(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),email text NOT NULL UNIQUE,name text NOT NULL,
 role text NOT NULL DEFAULT 'member' CHECK(role IN('super_admin','admin','manager','team_lead','member','viewer')),
 active boolean NOT NULL DEFAULT false,employee_id text,department text,location text,
 l1_id uuid REFERENCES users(id),l2_id uuid REFERENCES users(id),created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS teams(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),name text NOT NULL UNIQUE,lead_id uuid REFERENCES users(id),created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS team_members(team_id uuid NOT NULL REFERENCES teams(id) ON DELETE CASCADE,user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,membership_role text NOT NULL DEFAULT 'member',active boolean NOT NULL DEFAULT true,valid_from date DEFAULT CURRENT_DATE,valid_to date,PRIMARY KEY(team_id,user_id));
CREATE TABLE IF NOT EXISTS projects(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),name text NOT NULL,description text DEFAULT '',owner_id uuid REFERENCES users(id),status text NOT NULL DEFAULT 'active',created_by uuid REFERENCES users(id),created_at timestamptz DEFAULT now(),archived_at timestamptz);
CREATE TABLE IF NOT EXISTS project_members(project_id uuid REFERENCES projects(id) ON DELETE CASCADE,user_id uuid REFERENCES users(id) ON DELETE CASCADE,PRIMARY KEY(project_id,user_id));
CREATE TABLE IF NOT EXISTS tools(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),name text NOT NULL UNIQUE,url text,description text DEFAULT '',status text DEFAULT 'active',created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS project_tools(project_id uuid REFERENCES projects(id) ON DELETE CASCADE,tool_id uuid REFERENCES tools(id) ON DELETE CASCADE,PRIMARY KEY(project_id,tool_id));
CREATE SEQUENCE IF NOT EXISTS task_number_seq;
CREATE TABLE IF NOT EXISTS tasks(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_no text NOT NULL UNIQUE DEFAULT ('TCC-'||lpad(nextval('task_number_seq')::text,6,'0')),
 title text NOT NULL,description text NOT NULL DEFAULT '',type text NOT NULL DEFAULT 'individual',visibility text NOT NULL DEFAULT 'assigned' CHECK(visibility IN('personal','assigned','team','project','all')),
 status text NOT NULL DEFAULT 'created' CHECK(status IN('created','assigned','in_process','for_review','completed','on_hold','blocked','dead')),
 priority text NOT NULL DEFAULT 'medium' CHECK(priority IN('low','medium','high','critical')),
 creator_id uuid NOT NULL REFERENCES users(id),owner_id uuid NOT NULL REFERENCES users(id),assignee_id uuid REFERENCES users(id),reviewer_id uuid REFERENCES users(id),
 team_id uuid REFERENCES teams(id),project_id uuid REFERENCES projects(id),parent_id uuid REFERENCES tasks(id),
 approval_mode text NOT NULL DEFAULT 'self' CHECK(approval_mode IN('self','single','multi')),
 progress integer NOT NULL DEFAULT 0 CHECK(progress BETWEEN 0 AND 100),estimated_minutes integer CHECK(estimated_minutes >= 0),actual_minutes integer NOT NULL DEFAULT 0 CHECK(actual_minutes>=0),
 start_at timestamptz,due_at timestamptz,completed_at timestamptz,hold_reason text,blocked_reason text,dead_reason text,
 recurrence_rule jsonb,recurrence_parent_id uuid REFERENCES tasks(id),
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),deleted_at timestamptz
);
CREATE INDEX IF NOT EXISTS idx_tasks_assignee ON tasks(assignee_id,status);
CREATE INDEX IF NOT EXISTS idx_tasks_creator ON tasks(creator_id,visibility);
CREATE INDEX IF NOT EXISTS idx_tasks_due ON tasks(due_at);
CREATE TABLE IF NOT EXISTS task_collaborators(task_id uuid REFERENCES tasks(id) ON DELETE CASCADE,user_id uuid REFERENCES users(id) ON DELETE CASCADE,PRIMARY KEY(task_id,user_id));
CREATE TABLE IF NOT EXISTS comments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,author_id uuid NOT NULL REFERENCES users(id),body text NOT NULL,created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS task_checklist(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid REFERENCES tasks(id) ON DELETE CASCADE,label text NOT NULL,done boolean DEFAULT false,position integer DEFAULT 0,completed_by uuid REFERENCES users(id));
CREATE TABLE IF NOT EXISTS delegation_requests(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid NOT NULL REFERENCES tasks(id),requester_id uuid NOT NULL REFERENCES users(id),proposed_assignee_id uuid NOT NULL REFERENCES users(id),reason text NOT NULL,status text NOT NULL DEFAULT 'pending' CHECK(status IN('pending','approved','rejected')),reviewer_id uuid REFERENCES users(id),review_note text,created_at timestamptz DEFAULT now(),resolved_at timestamptz);
CREATE TABLE IF NOT EXISTS audit_log(id bigserial PRIMARY KEY,actor_id uuid REFERENCES users(id),entity_type text NOT NULL,entity_id uuid,action text NOT NULL,details jsonb DEFAULT '{}'::jsonb,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS feedback(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tool_id uuid REFERENCES tools(id),project_id uuid REFERENCES projects(id),reporter_id uuid NOT NULL REFERENCES users(id),title text NOT NULL,type text NOT NULL CHECK(type IN('bug','enhancement','change','usability')),module text,status text NOT NULL DEFAULT 'submitted',priority text DEFAULT 'medium',description text NOT NULL,expected text DEFAULT '',actual text DEFAULT '',steps text DEFAULT '',validated_by uuid REFERENCES users(id),created_at timestamptz DEFAULT now(),updated_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS notifications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid REFERENCES users(id),title text NOT NULL,body text DEFAULT '',url text,read_at timestamptz,created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS saved_views(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),owner_id uuid REFERENCES users(id),name text NOT NULL,config jsonb DEFAULT '{}'::jsonb);
CREATE TABLE IF NOT EXISTS documents(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),name text NOT NULL,storage_key text NOT NULL,content_type text,bytes bigint,uploaded_by uuid REFERENCES users(id),task_id uuid REFERENCES tasks(id),created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS test_plans(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),project_id uuid REFERENCES projects(id),name text NOT NULL,created_by uuid REFERENCES users(id),created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS test_cases(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),plan_id uuid REFERENCES test_plans(id) ON DELETE CASCADE,title text NOT NULL,steps text NOT NULL DEFAULT '',expected text NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS test_cycles(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),plan_id uuid REFERENCES test_plans(id),name text NOT NULL,environment text,status text DEFAULT 'planned',created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS test_executions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),cycle_id uuid REFERENCES test_cycles(id),case_id uuid REFERENCES test_cases(id),tester_id uuid REFERENCES users(id),result text CHECK(result IN('pass','fail','blocked','not_run')),notes text,executed_at timestamptz);
