CREATE TABLE public.platform_admins (user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.platform_admins TO authenticated; GRANT ALL ON public.platform_admins TO service_role;
ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_platform_admin ON public.platform_admins FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE FUNCTION public.is_platform_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.platform_admins WHERE user_id=auth.uid()) $$;
CREATE FUNCTION public.is_workspace_admin(w uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND workspace_id=w AND role='admin') $$;
CREATE FUNCTION public.platform_has_owner() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.platform_admins) $$;
REVOKE ALL ON FUNCTION public.is_platform_admin() FROM PUBLIC, anon; GRANT EXECUTE ON FUNCTION public.is_platform_admin() TO authenticated;
REVOKE ALL ON FUNCTION public.is_workspace_admin(uuid) FROM PUBLIC, anon; GRANT EXECUTE ON FUNCTION public.is_workspace_admin(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.platform_has_owner() FROM PUBLIC, anon; GRANT EXECUTE ON FUNCTION public.platform_has_owner() TO authenticated;

ALTER TABLE public.user_roles ADD COLUMN email text NOT NULL DEFAULT '';
CREATE POLICY workspace_admin_members ON public.user_roles FOR SELECT TO authenticated USING (public.is_workspace_admin(workspace_id) OR public.is_platform_admin());
CREATE POLICY platform_workspace_read ON public.production_workspaces FOR SELECT TO authenticated USING (public.is_platform_admin());

CREATE TABLE public.workspace_invites (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL REFERENCES public.production_workspaces(id) ON DELETE CASCADE, email text NOT NULL CHECK (email = lower(trim(email)) AND position('@' in email) > 1), role text NOT NULL CHECK (role IN ('admin','viewer')), created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (workspace_id, email));
GRANT SELECT ON public.workspace_invites TO authenticated; GRANT ALL ON public.workspace_invites TO service_role;
ALTER TABLE public.workspace_invites ENABLE ROW LEVEL SECURITY;
CREATE POLICY invite_read ON public.workspace_invites FOR SELECT TO authenticated USING (public.is_workspace_admin(workspace_id) OR public.is_platform_admin());

CREATE FUNCTION public.claim_platform_owner() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Acesso necessário'; END IF;
LOCK TABLE public.platform_admins IN EXCLUSIVE MODE;
IF EXISTS(SELECT 1 FROM public.platform_admins) THEN RAISE EXCEPTION 'A plataforma já tem um responsável'; END IF;
INSERT INTO public.platform_admins(user_id) VALUES (auth.uid()); END $$;

CREATE FUNCTION public.invite_workspace_member(p_workspace uuid, p_email text, p_role text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE e text := lower(trim(p_email)); u uuid; BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Acesso necessário'; END IF;
IF NOT (public.is_platform_admin() OR public.is_workspace_admin(p_workspace)) THEN RAISE EXCEPTION 'Sem permissão para gerenciar esta empresa'; END IF;
IF p_role NOT IN ('admin','viewer') THEN RAISE EXCEPTION 'Perfil inválido'; END IF;
IF e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'E-mail inválido'; END IF;
SELECT id INTO u FROM auth.users WHERE lower(email)=e AND email_confirmed_at IS NOT NULL;
IF u IS NOT NULL THEN
  INSERT INTO public.user_roles(user_id,workspace_id,role,email) VALUES (u,p_workspace,p_role,e) ON CONFLICT (user_id,workspace_id) DO UPDATE SET role=EXCLUDED.role, email=EXCLUDED.email;
  DELETE FROM public.workspace_invites WHERE workspace_id=p_workspace AND email=e;
ELSE
  INSERT INTO public.workspace_invites(workspace_id,email,role) VALUES (p_workspace,e,p_role) ON CONFLICT (workspace_id,email) DO UPDATE SET role=EXCLUDED.role;
END IF; END $$;

CREATE FUNCTION public.remove_workspace_member(p_workspace uuid, p_email text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE e text := lower(trim(p_email)); BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Acesso necessário'; END IF;
IF NOT (public.is_platform_admin() OR public.is_workspace_admin(p_workspace)) THEN RAISE EXCEPTION 'Sem permissão para gerenciar esta empresa'; END IF;
IF EXISTS(SELECT 1 FROM public.user_roles WHERE workspace_id=p_workspace AND email=e AND user_id=auth.uid()) THEN RAISE EXCEPTION 'Você não pode remover o próprio acesso'; END IF;
DELETE FROM public.workspace_invites WHERE workspace_id=p_workspace AND email=e;
DELETE FROM public.user_roles WHERE workspace_id=p_workspace AND email=e; END $$;

CREATE FUNCTION public.create_company(p_name text, p_admin_email text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE w uuid; BEGIN
IF NOT public.is_platform_admin() THEN RAISE EXCEPTION 'Apenas o responsável pela plataforma cria empresas'; END IF;
IF length(trim(coalesce(p_name,''))) NOT BETWEEN 2 AND 120 THEN RAISE EXCEPTION 'Informe o nome da empresa'; END IF;
INSERT INTO public.production_workspaces(name) VALUES (trim(p_name)) RETURNING id INTO w;
PERFORM public.invite_workspace_member(w, p_admin_email, 'admin');
RETURN w; END $$;

CREATE OR REPLACE FUNCTION public.initialize_production_workspace() RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE e text; w uuid; BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Acesso necessário'; END IF;
SELECT lower(email) INTO e FROM auth.users WHERE id=auth.uid() AND email_confirmed_at IS NOT NULL;
IF e IS NOT NULL THEN
  INSERT INTO public.user_roles(user_id,workspace_id,role,email) SELECT auth.uid(),i.workspace_id,i.role,e FROM public.workspace_invites i WHERE i.email=e ON CONFLICT (user_id,workspace_id) DO NOTHING;
  DELETE FROM public.workspace_invites WHERE email=e;
  UPDATE public.user_roles SET email=e WHERE user_id=auth.uid() AND email='';
END IF;
SELECT workspace_id INTO w FROM public.user_roles WHERE user_id=auth.uid() ORDER BY (role='admin') DESC LIMIT 1;
RETURN w; END $$;

DO $$ DECLARE f text; BEGIN FOREACH f IN ARRAY ARRAY['claim_platform_owner()','invite_workspace_member(uuid,text,text)','remove_workspace_member(uuid,text)','create_company(text,text)'] LOOP
EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon', f); EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated', f); END LOOP; END $$;