-- Apply workspace helper execution hardening to databases that already recorded migration 0021.
-- Keep this as a separate migration: editing an applied Drizzle migration does not rerun it.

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
