ALTER TABLE public.production_workspaces ADD COLUMN logo text CHECK (logo IS NULL OR (length(logo) <= 400000 AND logo ~ '^data:image/(png|jpeg|webp|svg\+xml);base64,'));
CREATE FUNCTION public.set_company_logo(p_workspace uuid, p_logo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NOT (public.is_workspace_admin(p_workspace) OR public.is_platform_admin()) THEN RAISE EXCEPTION 'Apenas administradores podem alterar o logotipo.'; END IF;
  UPDATE public.production_workspaces SET logo = NULLIF(p_logo,'') WHERE id = p_workspace;
END $$;
REVOKE ALL ON FUNCTION public.set_company_logo(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_company_logo(uuid,text) TO authenticated;