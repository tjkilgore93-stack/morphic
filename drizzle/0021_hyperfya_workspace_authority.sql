-- Hyperfya workspace authority foundation.
-- This migration adds tenant membership, explicit module grants, founder approvals,
-- and append-only approval events. It does not migrate or modify existing user data.

CREATE TABLE "workspaces" (
  "id" varchar(191) PRIMARY KEY NOT NULL,
  "name" varchar(160) NOT NULL,
  "owner_user_id" varchar(255) NOT NULL,
  "status" varchar(24) NOT NULL DEFAULT 'active',
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "workspaces_status_valid" CHECK ("status" IN ('active', 'suspended'))
);
--> statement-breakpoint
CREATE TABLE "workspace_members" (
  "id" varchar(191) PRIMARY KEY NOT NULL,
  "workspace_id" varchar(191) NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "user_id" varchar(255) NOT NULL,
  "role" varchar(24) NOT NULL,
  "status" varchar(24) NOT NULL DEFAULT 'active',
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "workspace_members_role_valid" CHECK ("role" IN ('founder', 'admin', 'manager', 'member')),
  CONSTRAINT "workspace_members_status_valid" CHECK ("status" IN ('active', 'suspended', 'revoked')),
  CONSTRAINT "workspace_members_workspace_user_unique" UNIQUE ("workspace_id", "user_id")
);
--> statement-breakpoint
CREATE TABLE "module_grants" (
  "id" varchar(191) PRIMARY KEY NOT NULL,
  "workspace_id" varchar(191) NOT NULL,
  "user_id" varchar(255) NOT NULL,
  "module_id" varchar(128) NOT NULL,
  "granted_by_user_id" varchar(255) NOT NULL,
  "status" varchar(24) NOT NULL DEFAULT 'active',
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "revoked_at" timestamptz,
  CONSTRAINT "module_grants_status_valid" CHECK ("status" IN ('active', 'revoked')),
  CONSTRAINT "module_grants_member_fk" FOREIGN KEY ("workspace_id", "user_id")
    REFERENCES "workspace_members"("workspace_id", "user_id") ON DELETE CASCADE,
  CONSTRAINT "module_grants_unique" UNIQUE ("workspace_id", "user_id", "module_id")
);
--> statement-breakpoint
CREATE TABLE "approval_requests" (
  "id" varchar(191) PRIMARY KEY NOT NULL,
  "workspace_id" varchar(191) NOT NULL,
  "requester_user_id" varchar(255) NOT NULL,
  "module_id" varchar(128) NOT NULL,
  "action" varchar(160) NOT NULL,
  "reason" text NOT NULL,
  "status" varchar(24) NOT NULL DEFAULT 'pending',
  "decided_by_user_id" varchar(255),
  "decision_note" text,
  "requested_at" timestamptz NOT NULL DEFAULT now(),
  "decided_at" timestamptz,
  "expires_at" timestamptz,
  CONSTRAINT "approval_requests_status_valid" CHECK ("status" IN ('pending', 'approved', 'rejected', 'revoked', 'expired')),
  CONSTRAINT "approval_requests_requester_fk" FOREIGN KEY ("workspace_id", "requester_user_id")
    REFERENCES "workspace_members"("workspace_id", "user_id") ON DELETE CASCADE,
  CONSTRAINT "approval_requests_id_workspace_unique" UNIQUE ("id", "workspace_id"),
  CONSTRAINT "approval_requests_decision_consistent" CHECK (
    ("status" = 'pending' AND "decided_by_user_id" IS NULL AND "decided_at" IS NULL)
    OR
    ("status" <> 'pending' AND "decided_by_user_id" IS NOT NULL AND "decided_at" IS NOT NULL)
  )
);
--> statement-breakpoint
CREATE TABLE "approval_events" (
  "id" varchar(191) PRIMARY KEY NOT NULL,
  "workspace_id" varchar(191) NOT NULL,
  "approval_request_id" varchar(191) NOT NULL,
  "actor_user_id" varchar(255) NOT NULL,
  "event_type" varchar(48) NOT NULL,
  "details" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "approval_events_request_workspace_fk"
    FOREIGN KEY ("approval_request_id", "workspace_id")
    REFERENCES "approval_requests"("id", "workspace_id") ON DELETE RESTRICT
);
--> statement-breakpoint
CREATE INDEX "workspaces_owner_status_idx" ON "workspaces" ("owner_user_id", "status");
--> statement-breakpoint
CREATE INDEX "workspace_members_user_status_idx" ON "workspace_members" ("user_id", "status");
--> statement-breakpoint
CREATE INDEX "module_grants_user_status_idx" ON "module_grants" ("workspace_id", "user_id", "status");
--> statement-breakpoint
CREATE INDEX "approval_requests_workspace_status_idx" ON "approval_requests" ("workspace_id", "status", "requested_at" DESC);
--> statement-breakpoint
CREATE INDEX "approval_events_request_created_idx" ON "approval_events" ("approval_request_id", "created_at");
--> statement-breakpoint
-- SECURITY DEFINER avoids recursive RLS evaluation when a policy checks membership.
-- The function returns only a boolean and is locked to a fixed search_path.
CREATE FUNCTION "hyperfya_has_workspace_role"(
  p_workspace_id varchar,
  p_allowed_roles text[]
) RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.workspace_members AS wm
    INNER JOIN public.workspaces AS w ON w.id = wm.workspace_id
    WHERE wm.workspace_id = p_workspace_id
      AND wm.user_id = nullif(current_setting('app.current_user_id', true), '')
      AND wm.status = 'active'
      AND w.status = 'active'
      AND wm.role = ANY (p_allowed_roles)
  );
$$;
--> statement-breakpoint
CREATE FUNCTION "hyperfya_has_workspace_role_any_status"(
  p_workspace_id varchar,
  p_allowed_roles text[]
) RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.workspace_members AS wm
    WHERE wm.workspace_id = p_workspace_id
      AND wm.user_id = nullif(current_setting('app.current_user_id', true), '')
      AND wm.status = 'active'
      AND wm.role = ANY (p_allowed_roles)
  );
$$;
--> statement-breakpoint
CREATE FUNCTION "hyperfya_is_workspace_owner"(
  p_workspace_id varchar,
  p_owner_user_id varchar
) RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.workspaces AS w
    WHERE w.id = p_workspace_id
      AND w.owner_user_id = p_owner_user_id
  );
$$;
--> statement-breakpoint
-- SECURITY DEFINER helpers are called by RLS policies and triggers.
-- Restrict direct execution to the application runtime role.
REVOKE ALL ON FUNCTION public.hyperfya_has_workspace_role(varchar, text[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.hyperfya_has_workspace_role_any_status(varchar, text[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.hyperfya_is_workspace_owner(varchar, varchar) FROM PUBLIC;
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') THEN
    GRANT EXECUTE ON FUNCTION public.hyperfya_has_workspace_role(varchar, text[]) TO app_user;
    GRANT EXECUTE ON FUNCTION public.hyperfya_has_workspace_role_any_status(varchar, text[]) TO app_user;
    GRANT EXECUTE ON FUNCTION public.hyperfya_is_workspace_owner(varchar, varchar) TO app_user;
  END IF;
END $$;
--> statement-breakpoint
-- Membership identity and founder status are immutable through ordinary updates.
CREATE FUNCTION "hyperfya_guard_workspace_member_update"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.workspace_id <> OLD.workspace_id OR NEW.user_id <> OLD.user_id THEN
    RAISE EXCEPTION 'Workspace membership identity is immutable';
  END IF;
  IF OLD.role = 'founder' AND (NEW.role <> 'founder' OR NEW.status <> 'active') THEN
    RAISE EXCEPTION 'Founder membership cannot be demoted or suspended';
  END IF;
  IF NEW.role = 'founder'
     AND NOT public.hyperfya_is_workspace_owner(NEW.workspace_id, NEW.user_id) THEN
    RAISE EXCEPTION 'Only the workspace owner may hold the founder role';
  END IF;
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "workspace_member_identity_guard"
BEFORE UPDATE ON "workspace_members"
FOR EACH ROW EXECUTE FUNCTION "hyperfya_guard_workspace_member_update"();
--> statement-breakpoint
CREATE FUNCTION "hyperfya_guard_module_grant_update"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.workspace_id <> OLD.workspace_id
     OR NEW.user_id <> OLD.user_id
     OR NEW.module_id <> OLD.module_id THEN
    RAISE EXCEPTION 'Module grant identity is immutable';
  END IF;
  IF NEW.granted_by_user_id <> OLD.granted_by_user_id
     AND NEW.granted_by_user_id <> nullif(current_setting('app.current_user_id', true), '') THEN
    RAISE EXCEPTION 'Module grant actor must match the authenticated workspace user';
  END IF;
  IF NEW.status = 'revoked' AND NEW.revoked_at IS NULL THEN
    RAISE EXCEPTION 'Revoked module grants require a revocation timestamp';
  END IF;
  IF NEW.status = 'active' AND NEW.revoked_at IS NOT NULL THEN
    RAISE EXCEPTION 'Active module grants cannot retain a revocation timestamp';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "module_grant_identity_guard"
BEFORE UPDATE ON "module_grants"
FOR EACH ROW EXECUTE FUNCTION "hyperfya_guard_module_grant_update"();
--> statement-breakpoint
CREATE FUNCTION "hyperfya_guard_approval_request_update"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.workspace_id <> OLD.workspace_id
     OR NEW.requester_user_id <> OLD.requester_user_id
     OR NEW.module_id <> OLD.module_id
     OR NEW.action <> OLD.action
     OR NEW.reason <> OLD.reason
     OR NEW.requested_at <> OLD.requested_at THEN
    RAISE EXCEPTION 'Approval request identity and submitted reason are immutable';
  END IF;

  IF OLD.status = 'pending' AND NEW.status NOT IN ('approved', 'rejected', 'revoked', 'expired') THEN
    RAISE EXCEPTION 'Invalid approval request state transition';
  END IF;
  IF OLD.status = 'approved' AND NEW.status NOT IN ('revoked', 'expired') THEN
    RAISE EXCEPTION 'Approved requests may only be revoked or expired';
  END IF;
  IF OLD.status IN ('rejected', 'revoked', 'expired') THEN
    RAISE EXCEPTION 'Closed approval requests are immutable';
  END IF;

  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "approval_request_identity_guard"
BEFORE UPDATE ON "approval_requests"
FOR EACH ROW EXECUTE FUNCTION "hyperfya_guard_approval_request_update"();
--> statement-breakpoint
ALTER TABLE "workspaces" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "workspace_members" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "module_grants" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "approval_requests" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "approval_events" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "workspace_members_read_workspace"
ON "workspaces" FOR SELECT TO public
USING (public.hyperfya_has_workspace_role(id, ARRAY['founder','admin','manager','member']));
--> statement-breakpoint
CREATE POLICY "workspace_owner_create_workspace"
ON "workspaces" FOR INSERT TO public
WITH CHECK (owner_user_id = nullif(current_setting('app.current_user_id', true), ''));
--> statement-breakpoint
CREATE POLICY "workspace_founder_update_workspace"
ON "workspaces" FOR UPDATE TO public
USING (public.hyperfya_has_workspace_role_any_status(id, ARRAY['founder']))
WITH CHECK (
  owner_user_id = nullif(current_setting('app.current_user_id', true), '')
  AND public.hyperfya_has_workspace_role_any_status(id, ARRAY['founder'])
);
--> statement-breakpoint
CREATE POLICY "workspace_members_read_roster"
ON "workspace_members" FOR SELECT TO public
USING (
  user_id = nullif(current_setting('app.current_user_id', true), '')
  OR public.hyperfya_has_workspace_role(workspace_id, ARRAY['founder','admin','manager'])
);
--> statement-breakpoint
CREATE POLICY "workspace_founder_bootstrap_membership"
ON "workspace_members" FOR INSERT TO public
WITH CHECK (
  (
    user_id = nullif(current_setting('app.current_user_id', true), '')
    AND role = 'founder'
    AND public.hyperfya_is_workspace_owner(workspace_id, user_id)
  )
  OR
  (
    role IN ('admin','manager','member')
    AND public.hyperfya_has_workspace_role(workspace_id, ARRAY['founder'])
  )
  OR
  (
    role IN ('manager','member')
    AND public.hyperfya_has_workspace_role(workspace_id, ARRAY['admin'])
  )
);
--> statement-breakpoint
CREATE POLICY "workspace_founder_admin_update_membership"
ON "workspace_members" FOR UPDATE TO public
USING (
  public.hyperfya_has_workspace_role(workspace_id, ARRAY['founder'])
  OR (
    role <> 'admin'
    AND public.hyperfya_has_workspace_role(workspace_id, ARRAY['admin'])
  )
)
WITH CHECK (
  (role <> 'founder' OR public.hyperfya_is_workspace_owner(workspace_id, user_id))
  AND (role <> 'admin' OR public.hyperfya_has_workspace_role(workspace_id, ARRAY['founder']))
);
--> statement-breakpoint
CREATE POLICY "module_grants_read_self_or_managers"
ON "module_grants" FOR SELECT TO public
USING (
  user_id = nullif(current_setting('app.current_user_id', true), '')
  OR public.hyperfya_has_workspace_role(workspace_id, ARRAY['founder','admin','manager'])
);
--> statement-breakpoint
CREATE POLICY "module_grants_insert_founder_admin"
ON "module_grants" FOR INSERT TO public
WITH CHECK (
  public.hyperfya_has_workspace_role(workspace_id, ARRAY['founder','admin'])
  AND granted_by_user_id = nullif(current_setting('app.current_user_id', true), '')
);
--> statement-breakpoint
CREATE POLICY "module_grants_update_founder_admin"
ON "module_grants" FOR UPDATE TO public
USING (public.hyperfya_has_workspace_role(workspace_id, ARRAY['founder','admin']))
WITH CHECK (public.hyperfya_has_workspace_role(workspace_id, ARRAY['founder','admin']));
--> statement-breakpoint
CREATE POLICY "module_grants_delete_founder_admin"
ON "module_grants" FOR DELETE TO public
USING (public.hyperfya_has_workspace_role(workspace_id, ARRAY['founder','admin']));
--> statement-breakpoint
CREATE POLICY "approval_requests_read_requester_or_managers"
ON "approval_requests" FOR SELECT TO public
USING (
  requester_user_id = nullif(current_setting('app.current_user_id', true), '')
  OR public.hyperfya_has_workspace_role(workspace_id, ARRAY['founder','admin','manager'])
);
--> statement-breakpoint
CREATE POLICY "approval_requests_submit_self"
ON "approval_requests" FOR INSERT TO public
WITH CHECK (
  requester_user_id = nullif(current_setting('app.current_user_id', true), '')
  AND public.hyperfya_has_workspace_role(workspace_id, ARRAY['founder','admin','manager','member'])
  AND status = 'pending'
  AND decided_by_user_id IS NULL
  AND decided_at IS NULL
);
--> statement-breakpoint
CREATE POLICY "approval_requests_founder_decide"
ON "approval_requests" FOR UPDATE TO public
USING (
  public.hyperfya_has_workspace_role(workspace_id, ARRAY['founder'])
  AND requester_user_id <> nullif(current_setting('app.current_user_id', true), '')
  AND status IN ('pending','approved')
)
WITH CHECK (
  public.hyperfya_has_workspace_role(workspace_id, ARRAY['founder'])
  AND requester_user_id <> nullif(current_setting('app.current_user_id', true), '')
  AND decided_by_user_id = nullif(current_setting('app.current_user_id', true), '')
  AND decided_at IS NOT NULL
  AND status IN ('approved','rejected','revoked','expired')
  AND (status <> 'approved' OR (expires_at IS NOT NULL AND expires_at > now()))
);
--> statement-breakpoint
CREATE POLICY "approval_requests_admin_revoke_inactive_requester"
ON "approval_requests" FOR UPDATE TO public
USING (
  public.hyperfya_has_workspace_role(workspace_id, ARRAY['founder','admin'])
  AND status = 'pending'
  AND EXISTS (
    SELECT 1 FROM public.workspace_members AS wm
    WHERE wm.workspace_id = approval_requests.workspace_id
      AND wm.user_id = approval_requests.requester_user_id
      AND wm.status IN ('suspended','revoked')
  )
)
WITH CHECK (
  public.hyperfya_has_workspace_role(workspace_id, ARRAY['founder','admin'])
  AND status = 'revoked'
  AND decided_by_user_id = nullif(current_setting('app.current_user_id', true), '')
  AND decided_at IS NOT NULL
);
--> statement-breakpoint
CREATE POLICY "approval_events_read_managers"
ON "approval_events" FOR SELECT TO public
USING (public.hyperfya_has_workspace_role(workspace_id, ARRAY['founder','admin','manager']));
--> statement-breakpoint
CREATE POLICY "approval_events_append_only"
ON "approval_events" FOR INSERT TO public
WITH CHECK (
  actor_user_id = nullif(current_setting('app.current_user_id', true), '')
  AND (
    public.hyperfya_has_workspace_role(workspace_id, ARRAY['founder','admin','manager'])
    OR EXISTS (
      SELECT 1 FROM public.approval_requests AS ar
      WHERE ar.id = approval_request_id
        AND ar.requester_user_id = nullif(current_setting('app.current_user_id', true), '')
    )
  )
);
--> statement-breakpoint
-- Runtime role receives only the table privileges needed by application paths.
-- Migrations continue to use the owner connection.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') THEN
    GRANT SELECT, INSERT, UPDATE ON "workspaces" TO app_user;
    GRANT SELECT, INSERT, UPDATE ON "workspace_members" TO app_user;
    GRANT SELECT, INSERT, UPDATE, DELETE ON "module_grants" TO app_user;
    GRANT SELECT, INSERT, UPDATE ON "approval_requests" TO app_user;
    GRANT SELECT, INSERT ON "approval_events" TO app_user;
  END IF;
END $$;
