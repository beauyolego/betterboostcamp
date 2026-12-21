-- BetterBoostcamp v6 — Lot 2 Security & Performance Hardening
-- 1. Revoke anonymous execution on SECURITY DEFINER RPCs
REVOKE EXECUTE ON FUNCTION public.lock_verified_td(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lock_verified_td(text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.set_user_role(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_user_role(uuid, text) TO authenticated;

-- 2. Consolidate global_config policies to eliminate overlapping permissive policies
DROP POLICY IF EXISTS global_config_dev_write ON public.global_config;
DROP POLICY IF EXISTS global_config_admin_announcement_insert ON public.global_config;
DROP POLICY IF EXISTS global_config_admin_announcement_update ON public.global_config;

CREATE POLICY global_config_insert ON public.global_config
  FOR INSERT TO authenticated
  WITH CHECK (
    private.is_dev()
    OR (key = 'announcement_banner' AND private.is_staff())
  );

CREATE POLICY global_config_update ON public.global_config
  FOR UPDATE TO authenticated
  USING (
    private.is_dev()
    OR (key = 'announcement_banner' AND private.is_staff())
  )
  WITH CHECK (
    private.is_dev()
    OR (key = 'announcement_banner' AND private.is_staff())
  );

CREATE POLICY global_config_delete ON public.global_config
  FOR DELETE TO authenticated
  USING (private.is_dev());
