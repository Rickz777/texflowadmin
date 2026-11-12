ALTER TABLE public.production_workspaces ADD COLUMN IF NOT EXISTS loss_limit numeric(5,2) NOT NULL DEFAULT 4;
ALTER TABLE public.production_workspaces ADD CONSTRAINT production_workspaces_loss_limit_range CHECK (loss_limit > 0 AND loss_limit <= 100);
CREATE OR REPLACE FUNCTION public.set_company_loss_limit(p_workspace uuid, p_limit numeric) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Acesso necessário'; END IF;
  IF NOT (public.is_workspace_admin(p_workspace) OR public.is_platform_admin()) THEN RAISE EXCEPTION 'Apenas administradores alteram a tolerância'; END IF;
  IF p_limit IS NULL OR p_limit <= 0 OR p_limit > 100 THEN RAISE EXCEPTION 'Informe uma tolerância entre 0,01%% e 100%%'; END IF;
  UPDATE public.production_workspaces SET loss_limit = round(p_limit, 2) WHERE id = p_workspace;
END $$;
REVOKE ALL ON FUNCTION public.set_company_loss_limit(uuid, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_company_loss_limit(uuid, numeric) TO authenticated;